import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { I18nService } from '../../i18n/i18n.service';
import { MatIconModule } from '@angular/material/icon';
import { DIFF, Diff, NETS, Net, hm, norm } from '../config';
import { DataService, Trail } from '../data.service';
import { FavoritesService } from '../favorites.service';
import { MapStateService, TrailSort } from '../map-state.service';
import { Chip, FilterChips } from './filter-chips';

/** Destination « Sentiers » : recherche, filtres par réseau, chemins et pistes, liste (le détail s'ouvre dans le panneau). */
@Component({
  selector: 'odo-trails-tab',
  imports: [ScrollingModule, MatListModule, MatDividerModule, MatFormFieldModule, MatInputModule, MatSlideToggleModule, MatMenuModule, MatButtonModule, FilterChips, MatIconModule],
  template: `
    <div class="tools">
      <mat-form-field appearance="fill" subscriptSizing="dynamic" class="odo-search">
        <mat-icon matIconPrefix svgIcon="search"></mat-icon>
        <input matInput type="search" [placeholder]="i18n.t('searchTrail')" [attr.aria-label]="i18n.t('searchTrail')" [value]="q()" (input)="q.set($any($event.target).value)" autocomplete="off" />
      </mat-form-field>
      <!-- difficulté d'abord (ce que cherche le randonneur) ; en mots ; les cotations CAI et SAC sont expliquées dans la légende et le détail du sentier.
           Couleurs sur les puces seulement quand la carte colore de cette façon (légende). -->
      <odo-filter-chips [chips]="levelChips()" [selected]="state.levels()" [label]="i18n.t('difficulty')" [colored]="state.colorBy() === 'diff'"
        (toggle)="toggleLevel($any($event))" (solo)="state.levels.set(single($any($event)))" (all)="allLevels($event)" />
      <odo-filter-chips [chips]="chips()" [selected]="state.nets()" [label]="i18n.t('network')" [colored]="state.colorBy() === 'net'"
        (toggle)="toggle($any($event))" (solo)="state.nets.set(single($any($event)))" (all)="all($event)" />
      <mat-slide-toggle [checked]="state.showPaths()" (change)="state.showPaths.set($event.checked)">{{ i18n.t('showPaths') }}</mat-slide-toggle>
    </div>
    <mat-divider></mat-divider>
    <!-- nombre et tri juste au-dessus de la liste : toujours visibles, même quand les filtres défilent -->
    <div class="sort">
      <span class="mat-body-medium count">{{ i18n.plural('trailCount', list().length) }}</span>
      <button mat-button [matMenuTriggerFor]="sortMenu" [attr.aria-label]="i18n.t('sortBy') + ' : ' + i18n.t('sort_' + state.trailSort())">
        <mat-icon svgIcon="sort"></mat-icon> {{ i18n.t('sort_' + state.trailSort()) }}</button>
      <mat-menu #sortMenu="matMenu" xPosition="before">
        @for (o of SORTS; track o) {
          <button mat-menu-item role="menuitemradio" [attr.aria-checked]="state.trailSort() === o" (click)="state.trailSort.set(o)">
            @if (state.trailSort() === o) { <mat-icon svgIcon="check"></mat-icon> } @else { <mat-icon></mat-icon> }
            <span>{{ i18n.t('sort_' + o) }}</span>
          </button>
        }
      </mat-menu>
    </div>
    <cdk-virtual-scroll-viewport [itemSize]="ITEM" class="vlist">
      <mat-action-list>
        <button mat-list-item *cdkVirtualFor="let x of list(); trackBy: trackId" [activated]="state.selectedId() === x.id"
          (click)="state.selectTrail(x)">
          <mat-icon matListItemIcon svgIcon="hiking" [style.color]="state.trailColor(x)"></mat-icon>
          <span matListItemTitle>{{ title(x) }}@if (favs.has(x.id)) { ♥ }</span>
          <span matListItemLine>{{ sub(x) }}</span>
        </button>
      </mat-action-list>
    </cdk-virtual-scroll-viewport>
    @if (!list().length && data.loaded()) { <p class="mat-body-medium tools">{{ i18n.t('noTrail') }}</p> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; }
    .tools { display: flex; flex-direction: column; gap: 8px; padding: 8px 16px; flex: none; max-height: 55%; overflow-y: auto; }
    // les noms longs sont coupés par la liste Material : pas de défilement horizontal
    .vlist { overflow-x: hidden; }
    .vlist ::ng-deep .cdk-virtual-scroll-content-wrapper { right: 0; }
    .vlist { flex: 1; }
    .sort { display: flex; align-items: center; gap: 8px; padding: 4px 4px 0 16px; flex: none; }
    .count { flex: 1; color: var(--mat-sys-on-surface-variant); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrailsTab {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  /** hauteur d'une ligne de liste Material à deux lignes (titre + détail) */
  protected readonly ITEM = 64;
  protected readonly data = inject(DataService);
  protected readonly favs = inject(FavoritesService);
  protected readonly q = signal('');
  private readonly viewport = viewChild(CdkVirtualScrollViewport);

  constructor() {
    // la liste a été mesurée cachée ou à une autre hauteur (panneau glissant, mise en page) : on la remesure
    effect(() => {
      this.state.sheet(); this.state.paneOpen(); this.state.layout();
      if (this.state.tab() !== 'trails' || this.state.selection()) return;
      setTimeout(() => this.viewport()?.checkViewportSize()); setTimeout(() => this.viewport()?.checkViewportSize(), 400);
    });
  }

  protected readonly chips = computed<Chip[]>(() => {
    const counts = new Map<Net, number>();
    for (const x of this.data.trails()) counts.set(x.net, (counts.get(x.net) ?? 0) + 1);
    return (Object.keys(NETS) as Net[]).filter((k) => counts.has(k))
      .map((k) => ({ key: k, label: this.i18n.t('nets.' + k), color: NETS[k].color, count: counts.get(k)! }));
  });

  protected readonly levelChips = computed<Chip[]>(() => {
    const counts = new Map<Diff, number>();
    for (const x of this.data.trails()) counts.set(x.level, (counts.get(x.level) ?? 0) + 1);
    return (Object.keys(DIFF) as Diff[]).filter((k) => counts.has(k))
      .map((k) => ({ key: k, label: this.state.levelWord(k), color: DIFF[k], count: counts.get(k)! }));
  });
  protected readonly SORTS: TrailSort[] = ['default', 'time', 'length', 'gain'];

  protected readonly list = computed(() => {
    const q = norm(this.q()), by = this.state.trailSort();
    const found = this.data.trails().filter((x) => this.state.nets().has(x.net) && this.state.levels().has(x.level)
      && (!q || norm([this.state.trailTitle(x.p), x.p['name'], x.p['ref'], x.p['from'], x.p['to'], x.p['description']].join(' ')).includes(q)));
    if (by === 'default') return found; // réseau, puis numéro (ordre des données)
    // du plus court au plus long ; sans profil (ni durée ni dénivelé), à la fin
    const key = (x: Trail): number => {
      const st = x.p['stats'];
      return by === 'length' ? (st ? st.km : x.km) : st ? (by === 'time' ? st.minutes : st.gain) : Infinity;
    };
    return [...found].sort((a, b) => key(a) - key(b));
  });

  /** Nom du sentier, précédé de son numéro s'il n'y figure pas déjà (« AATE28 · Alpe Adria Trail E28 » : le nom seul) */
  protected title(x: Trail): string {
    const t = this.state.trailTitle(x.p), ref = x.p['ref'];
    const flat = (v: string): string => norm(v).replace(/[^a-z0-9]/g, '');
    return ref && !flat(t).includes(flat(ref)) ? `${ref} · ${t}` : t;
  }

  /** Ce qui compte pour préparer la sortie : distance, dénivelé positif, durée, difficulté (CAI, sinon SAC estimée).
   *  Le réseau se lit à la couleur et dans les filtres. */
  protected sub(x: Trail): string {
    const st = x.p['stats'];
    return [`${this.i18n.num(st ? st.km : x.km, 1)} km`, st && `+${this.i18n.num(st.gain)} m`, st && hm(st.minutes),
      this.state.levelWord(x.level)].filter(Boolean).join(' · ');
  }
  protected trackId = (_: number, x: { id: string }) => x.id;
  protected toggle(k: Net): void {
    const s = new Set(this.state.nets());
    if (s.has(k)) s.delete(k); else s.add(k);
    this.state.nets.set(s);
  }
  protected single<K>(k: K): Set<K> { return new Set([k]); }
  protected toggleLevel(k: Diff): void {
    const s = new Set(this.state.levels());
    if (s.has(k)) s.delete(k); else s.add(k);
    this.state.levels.set(s);
  }
  protected allLevels(on: boolean): void { this.state.levels.set(new Set(on ? this.levelChips().map((c) => c.key as Diff) : [])); }
  protected all(on: boolean): void { this.state.nets.set(new Set(on ? this.chips().map((c) => c.key as Net) : [])); }
}
