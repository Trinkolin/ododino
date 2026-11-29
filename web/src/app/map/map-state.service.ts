import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { map } from 'rxjs';
import { CATS, Cat, HIDDEN_BY_DEFAULT, NETS, Net, DIFF, Diff, diffLevel } from './config';
import { DataService, Poi, Props, Trail } from './data.service';
import { I18nService } from '../i18n/i18n.service';

const COMPACT = '(max-width: 599.98px)', MEDIUM = '(max-width: 839.98px)';

/** Ordre de la liste des sentiers : réseau puis numéro (par défaut), durée, longueur, dénivelé positif */
export type TrailSort = 'default' | 'time' | 'length' | 'gain';
export type Tab = 'discover' | 'pois' | 'trails' | 'route' | 'offline';
/** Classes de fenêtre Material 3 : téléphone (< 600 px), tablette (< 840 px), ordinateur */
export type Layout = 'compact' | 'medium' | 'expanded';
/** Téléphone : panneau du bas fermé (par défaut), ouvert à mi-hauteur (la carte reste visible au-dessus)
 *  ou agrandi en plein écran (pour lire une liste ou une fiche) */
export type Sheet = 'closed' | 'open' | 'full';
/** largeur du panneau liste / détail (M3 : 360 dp) */
export const PANE = 360;
/** Hauteur du panneau du bas dans une zone de hauteur h : 60 % (la carte reste visible au-dessus) ou toute la zone */
export const sheetHeight = (s: Sheet, h: number): number => (s === 'full' ? h : s === 'open' ? Math.round(h * 0.6) : 0);
export type Selection = { kind: 'poi'; item: Poi } | { kind: 'trail'; item: Trail } | null;

/** Ce que la carte sait faire pour le reste de l'app (fourni par MapView une fois Leaflet prêt). */
export interface MapApi {
  flyTo(lat: number, lon: number, zoom?: number): void;
  fitTrail(t: Trail): void;
  fitHome(): void;
  /** Point d'un profil d'altitude survolé (null : l'enlever) */
  showPoint(p: { lat: number; lon: number } | null, color?: string): void;
  fitCoords(lonLats: number[][]): void;
}

/** État partagé de la page carte : onglet, tiroir mobile, filtres, sélection, couleur des sentiers. */
@Injectable({ providedIn: 'root' })
export class MapStateService {
  private readonly i18n = inject(I18nService);
  private readonly data = inject(DataService);

  readonly tab = signal<Tab>('discover');
  /** Tablette : panneau ouvert par-dessus la carte (sur ordinateur, il reste à côté) */
  readonly paneOpen = signal(true);
  /** Téléphone : position du panneau glissant */
  readonly sheet = signal<Sheet>('closed');
  /** hauteur de la zone carte + panneau (mesurée par la page) */
  readonly stageH = signal(0);
  readonly selection = signal<Selection>(null);
  readonly cats = signal<ReadonlySet<Cat>>(new Set((Object.keys(CATS) as Cat[]).filter((k) => !HIDDEN_BY_DEFAULT.includes(k))));
  readonly nets = signal<ReadonlySet<Net>>(new Set(Object.keys(NETS) as Net[]));
  /** Sentiers : niveaux de difficulté affichés (liste et carte) et ordre de la liste */
  readonly levels = signal<ReadonlySet<Diff>>(new Set(Object.keys(DIFF) as Diff[]));
  readonly trailSort = signal<TrailSort>('default');
  readonly colorBy = signal<'diff' | 'net'>('diff');
  readonly showPaths = signal(true);
  map: MapApi | null = null;

  readonly trailColor = (t: Trail): string => (this.colorBy() === 'diff' ? DIFF[t.level] : NETS[t.net].color);

  readonly layout = toSignal(inject(BreakpointObserver).observe([COMPACT, MEDIUM]).pipe(
    map((r): Layout => (r.breakpoints[COMPACT] ? 'compact' : r.breakpoints[MEDIUM] ? 'medium' : 'expanded'))),
  { initialValue: 'expanded' as Layout });
  /** Téléphone : barre de navigation en bas et panneau glissant */
  readonly handset = computed(() => this.layout() === 'compact');
  /** Destination que la carte met en avant : aucune (tout est montré) quand le panneau est fermé */
  readonly mapFocus = computed<Tab | null>(() => {
    const l = this.layout();
    if ((l === 'compact' && this.sheet() === 'closed') || (l === 'medium' && !this.paneOpen())) return null;
    return this.tab();
  });
  /** Partie de la carte couverte par le panneau (pour centrer et cadrer dans ce qui reste visible) */
  readonly inset = computed(() => {
    const l = this.layout();
    if (l === 'compact') return { left: 0, bottom: sheetHeight(this.sheet(), this.stageH()) };
    return { left: l === 'medium' && this.paneOpen() ? PANE : 0, bottom: 0 };
  });

  // ---------- Noms (selon la langue courante) ----------
  poiTitle(p: Props): string {
    const l = this.i18n.lang();
    return p[`name:${l}`] || p['name'] || p['name:it'] || p['name:sl'] || this.i18n.cat(p['cat'], true);
  }
  /** Village : nom slovène en slovène, sinon le nom OSM (souvent bilingue, comme sur les panneaux) */
  placeTitle(p: Props): string {
    return (this.i18n.lang() === 'sl' && p['name:sl']) || p['name'];
  }
  /** Type d'un lieu au singulier, plus précis que la catégorie pour l'eau : cascade, source, fontaine */
  poiKind(x: Poi): string {
    const p = x.p;
    if (x.cat === 'water' || x.cat === 'drinking') {
      const k = p['waterway'] === 'waterfall' || p['natural'] === 'waterfall' ? 'waterfall'
        : p['natural'] === 'spring' ? 'spring' : p['amenity'] === 'fountain' ? 'fountain' : '';
      if (k) return this.i18n.t('kind_' + k);
    }
    return this.i18n.cat(x.cat, true);
  }
  /** « près de Klenje » : le village le plus proche */
  nearText(x: Poi): string {
    return x.near ? this.i18n.t('nearPlace').replace('{x}', this.placeTitle(x.near)) : '';
  }
  trailTitle(p: Props): string {
    const n = p[`name:${this.i18n.lang()}`] || p['name'];
    if (n) return n;
    if (p['ref'] && /^\d/.test(p['ref'])) return this.i18n.t('caiTrail').replace('{ref}', p['ref']);
    if (p['ref'] === 'SI') return 'Sentiero Italia CAI';
    if (p['from'] && p['to']) return `${p['from']} – ${p['to']}`;
    return p['ref'] || this.i18n.t('unnamed');
  }
  /** Difficulté en clair : cotation CAI, sinon le niveau en mots suivi de l'estimation SAC, présentée comme telle. */
  diffText(p: Props): string {
    const cai = this.i18n.raw(`cai.${p['cai_scale']}`);
    if ((typeof cai === 'string' && cai) || p['cai_scale']) return (typeof cai === 'string' && cai) || p['cai_scale'];
    if (!p['sac_max']) return this.i18n.t('notRated');
    return `${this.levelWord(diffLevel(p))} – ${this.i18n.t('sacEst').replace('{x}', p['sac_max'])}`;
  }
  /** Niveau en un mot (« Facile », « Expérimentés », « Alpin », « Non coté ») : la légende sans ses codes entre parenthèses */
  levelWord(level: Diff): string { return this.i18n.t('diff_' + level).replace(/\s*\(.*\)\s*$/, ''); }

  // ---------- Sélection ----------
  readonly selectedId = computed(() => this.selection()?.item.id ?? null);

  selectPoi(item: Poi, move = true): void {
    this.selection.set({ kind: 'poi', item });
    if (this.tab() === 'trails') this.tab.set('pois'); // la navigation suit : un lieu ouvert depuis « Sentiers » → « Lieux »
    this.showPanel(true);
    if (move) this.map?.flyTo(item.lat, item.lon, 15);
  }
  selectTrail(item: Trail, fit = true): void {
    this.selection.set({ kind: 'trail', item });
    if (this.tab() === 'pois') this.tab.set('trails'); // un sentier ouvert depuis « Lieux » → « Sentiers »
    this.showPanel(true);
    if (fit) this.map?.fitTrail(item);
  }
  clear(): void { this.selection.set(null); }

  /** Ouvre un lieu ou un sentier par son identifiant OSM (#poi=…, #trail=…, favoris, fiches). */
  open(id: string): void {
    const poi = this.data.pois().find((x) => x.id === id);
    if (poi) { this.selectPoi(poi); return; }
    const trail = this.data.trails().find((x) => x.id === id);
    if (trail) this.selectTrail(trail);
  }

  /** Ouvre ou ferme le panneau : en bas de l'écran sur téléphone, par-dessus la carte sur tablette ;
   *  sur ordinateur il reste toujours à côté de la carte. */
  showPanel(open: boolean): void {
    if (this.layout() === 'compact') this.sheet.set(open ? 'open' : 'closed');
    else if (this.layout() === 'medium') this.paneOpen.set(open);
  }

  /** Barre de navigation : une destination ; toucher celle qui est active referme le panneau (téléphone, tablette). */
  go(tab: Tab): void {
    // téléphone : toucher la destination dont le panneau est ouvert le referme
    if (this.layout() === 'compact' && this.tab() === tab && this.sheet() !== 'closed' && !this.selection()) {
      this.sheet.set('closed');
      return;
    }
    // tablette : même chose pour le panneau posé sur la carte
    if (this.layout() === 'medium' && this.tab() === tab && !this.selection()) {
      this.paneOpen.update((v) => !v);
      return;
    }
    this.tab.set(tab);
    this.clear();
    if (this.sheet() !== 'full') this.showPanel(true); // agrandi : il le reste en changeant de destination
  }
}
