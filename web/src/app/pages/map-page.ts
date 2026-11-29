import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, computed, effect, inject, signal, untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { I18nService } from '../i18n/i18n.service';
import { MatIconModule } from '@angular/material/icon';
import { DataService } from '../map/data.service';
import { MapStateService, sheetHeight } from '../map/map-state.service';
import { DESTINATIONS, Nav } from '../map/nav';
import { ROUTE_PLANNER } from '../map/config';
import { MapView } from '../map/map-view';
import { SelectionCard } from '../map/selection-card';
import { DiscoverTab } from '../map/panel/discover-tab';
import { PoisTab } from '../map/panel/pois-tab';
import { TrailsTab } from '../map/panel/trails-tab';
import { RouteTab } from '../map/panel/route-tab';
import { OfflineTab } from '../offline/offline-tab';
import { RouteService } from '../map/route.service';

/**
 * Page principale, en Material 3 : navigation (rail ou barre du bas), panneau liste / détail et carte.
 * Sur téléphone, le panneau glisse depuis le bas (aperçu, moitié, plein écran) par sa poignée.
 */
@Component({
  selector: 'odo-map-page',
  imports: [NgTemplateOutlet, MatButtonModule, MatCardModule, MatDividerModule, RouterLink, MatIconModule, Nav, MapView, SelectionCard, DiscoverTab, PoisTab, TrailsTab, RouteTab, OfflineTab],
  templateUrl: './map-page.html',
  styleUrl: './map-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapPage {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  private readonly data = inject(DataService);
  private readonly route = inject(RouteService);
  private readonly activated = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly mapView = viewChild(MapView);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  protected readonly dests = DESTINATIONS;
  /** titre du panneau : la destination courante */
  protected readonly title = computed(() => this.i18n.t(DESTINATIONS.find((d) => d.key === this.state.tab())!.label));

  // ---------- Panneau du bas (téléphone) ----------
  /** hauteur pendant qu'on fait glisser la poignée (null : au repos) */
  protected readonly drag = signal<number | null>(null);
  protected readonly sheetPx = computed(() => this.drag() ?? sheetHeight(this.state.sheet(), this.state.stageH()));
  private start: { y: number; h: number } | null = null;
  /** Avertissement de sécurité fermé (localStorage « ododino.safetyOk ») : lu après l'affichage, pour que la
   *  page pré-rendue et celle du navigateur partent du même état */
  protected readonly safetyOk = signal(true);
  /** date des données OSM (data/meta.json) */
  protected readonly updated = computed(() => {
    const u = this.data.updated(); return u ? new Date(u).toLocaleDateString(this.i18n.locale()) : '';
  });
  protected dismissSafety(): void {
    this.safetyOk.set(true);
    try { localStorage.setItem('ododino.safetyOk', '1'); } catch { /* stockage indisponible */ }
  }

  constructor() {
    afterNextRender(() => {
      try { this.safetyOk.set(!!localStorage.getItem('ododino.safetyOk')); } catch { this.safetyOk.set(false); }
    });
    // Liens profonds de la version actuelle : #poi=node/…, #trail=relation/…, #route=lon,lat;…&o=…
    effect(() => {
      if (!this.data.loaded()) return;
      untracked(() => {
        // fragment du routeur : à jour même quand on arrive d'une fiche (« Voir sur la carte »)
        const m = ('#' + (this.activated.snapshot.fragment ?? '')).match(/^#(poi|trail|route)=(.+)$/);
        if (!m) return;
        if (m[1] === 'route') {
          if (!ROUTE_PLANNER) return; // traceur retiré : la carte s'ouvre normalement
          this.state.tab.set('route');
          this.route.fromHash(decodeURIComponent(m[2])).then((pts) => this.state.map?.fitCoords(pts)).catch(() => undefined);
        } else this.state.open(decodeURIComponent(m[2]));
      });
    });
    // L'adresse suit l'état : l'itinéraire s'il y en a un, sinon le lieu ou le sentier choisi
    effect(() => {
      const s = this.state.selection(), r = this.route.hash();
      if (!this.browser || !this.data.loaded()) return;
      const h = r ? `#route=${r}` : s ? `#${s.kind}=${s.item.id}` : '';
      if (location.hash !== h) history.replaceState(history.state, '', location.pathname + location.search + h);
    });
    // la carte change de taille quand la mise en page change (rail, panneau à côté ou par-dessus) : Leaflet doit le savoir
    effect(() => { this.state.layout(); setTimeout(() => this.mapView()?.invalidate(), 300); });
    // hauteur de la zone carte : positions du panneau glissant
    afterNextRender(() => {
      const ro = new ResizeObserver(([e]) => this.state.stageH.set(Math.round(e.contentRect.height)));
      ro.observe(this.stage().nativeElement);
      this.destroyRef.onDestroy(() => ro.disconnect());
    });
  }
  private readonly destroyRef = inject(DestroyRef);

  protected dragStart(e: PointerEvent): void {
    this.start = { y: e.clientY, h: this.sheetPx() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  protected dragMove(e: PointerEvent): void {
    if (!this.start) return;
    const dy = this.start.y - e.clientY;
    if (this.drag() === null && Math.abs(dy) < 6) return; // simple toucher
    this.drag.set(Math.max(0, Math.min(this.state.stageH(), this.start.h + dy))); // vers le haut (agrandir) ou le bas
  }
  /**
   * Relâché : le panneau se pose sur la position la plus proche (fermé, mi-hauteur, plein écran) ; un petit
   * glissement le ramène où il était. Un simple toucher de la poignée l'agrandit ou le réduit.
   */
  protected dragEnd(_: PointerEvent | null): void {
    if (!this.start) return;
    const h = this.drag(), from = this.start.h;
    this.start = null;
    this.drag.set(null);
    if (h === null) { this.toggleSize(); return; }
    if (Math.abs(h - from) < 40) return;
    const H = this.state.stageH();
    const stops = (['closed', 'open', 'full'] as const).map((s) => ({ s, d: Math.abs(sheetHeight(s, H) - h) }));
    this.state.sheet.set(stops.reduce((a, b) => (b.d < a.d ? b : a)).s);
  }
  /** Geste interrompu par le navigateur : le panneau se pose où on l'a mené, sans changer de taille sur un simple toucher */
  protected dragCancel(): void {
    if (this.drag() === null) { this.start = null; return; }
    this.dragEnd(null);
  }
  /** Poignée touchée (ou Entrée au clavier) : mi-hauteur ↔ plein écran */
  protected toggleSize(): void { this.state.sheet.update((s) => (s === 'full' ? 'open' : 'full')); }
}
