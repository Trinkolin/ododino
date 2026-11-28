import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { I18nService } from '../../i18n/i18n.service';
import { MatIconModule } from '@angular/material/icon';
import { NETS, Net, hm, norm } from '../config';
import { DataService, Trail } from '../data.service';
import { FavoritesService } from '../favorites.service';
import { MapStateService } from '../map-state.service';
import { Chip, FilterChips } from './filter-chips';

/** Destination « Sentiers » : recherche, filtres par réseau, chemins et pistes, liste (le détail s'ouvre dans le panneau). */
@Component({
  selector: 'odo-trails-tab',
  imports: [ScrollingModule, MatListModule, MatDividerModule, MatFormFieldModule, MatInputModule, MatSlideToggleModule, FilterChips, MatIconModule],
  template: `
    <div class="tools">
      <mat-form-field appearance="fill" subscriptSizing="dynamic" class="odo-search">
        <mat-icon matIconPrefix svgIcon="search"></mat-icon>
        <input matInput type="search" [placeholder]="i18n.t('searchTrail')" [attr.aria-label]="i18n.t('searchTrail')" [value]="q()" (input)="q.set($any($event.target).value)" autocomplete="off" />
      </mat-form-field>
      <!-- couleurs des réseaux sur les puces seulement quand la carte colore par réseau (légende « Réseau ») -->
      <odo-filter-chips [chips]="chips()" [selected]="state.nets()" [label]="i18n.t('tabTrails')" [colored]="state.colorBy() === 'net'"
        (toggle)="toggle($any($event))" (solo)="state.nets.set(single($any($event)))" (all)="all($event)" />
      <mat-slide-toggle [checked]="state.showPaths()" (change)="state.showPaths.set($event.checked)">{{ i18n.t('showPaths') }}</mat-slide-toggle>
    </div>
    <mat-divider></mat-divider>
    <cdk-virtual-scroll-viewport [itemSize]="ITEM" class="vlist">
      <mat-action-list>
        <button mat-list-item *cdkVirtualFor="let x of list(); trackBy: trackId" [activated]="state.selectedId() === x.id"
          (click)="state.selectTrail(x)">
          <mat-icon matListItemIcon svgIcon="hiking" [style.color]="state.trailColor(x)"></mat-icon>
          <span matListItemTitle>@if (x.p['ref']) { {{ x.p['ref'] }} · }{{ state.trailTitle(x.p) }}@if (favs.has(x.id)) { ♥ }</span>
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

  protected readonly list = computed(() => {
    const q = norm(this.q());
    return this.data.trails().filter((x) => this.state.nets().has(x.net)
      && (!q || norm([this.state.trailTitle(x.p), x.p['name'], x.p['ref'], x.p['from'], x.p['to'], x.p['description']].join(' ')).includes(q)));
  });

  /** Ce qui compte pour préparer la sortie : distance, dénivelé positif, durée, difficulté (CAI, sinon SAC estimée).
   *  Le réseau se lit à la couleur et dans les filtres. */
  protected sub(x: Trail): string {
    const st = x.p['stats'];
    return [`${this.i18n.num(st ? st.km : x.km, 1)} km`, st && `+${this.i18n.num(st.gain)} m`, st && hm(st.minutes),
      x.p['cai_scale'] || x.p['sac_max']].filter(Boolean).join(' · ');
  }
  protected trackId = (_: number, x: { id: string }) => x.id;
  protected toggle(k: Net): void {
    const s = new Set(this.state.nets());
    if (s.has(k)) s.delete(k); else s.add(k);
    this.state.nets.set(s);
  }
  protected single(k: Net): Set<Net> { return new Set([k]); }
  protected all(on: boolean): void { this.state.nets.set(new Set(on ? this.chips().map((c) => c.key as Net) : [])); }
}
