import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { I18nService } from '../../i18n/i18n.service';
import { MatIconModule } from '@angular/material/icon';
import { CATS, Cat, norm } from '../config';
import { DataService, Place, Poi } from '../data.service';
import { FavoritesService } from '../favorites.service';
import { MapStateService } from '../map-state.service';
import { Chip, FilterChips } from './filter-chips';

/** Onglet « Lieux » : recherche, filtres par catégorie, liste (lieux à fiche d'abord, ★). */
@Component({
  selector: 'odo-pois-tab',
  imports: [ScrollingModule, MatListModule, MatDividerModule, MatFormFieldModule, MatInputModule, FilterChips, MatIconModule],
  template: `
    <div class="tools">
      <mat-form-field appearance="fill" subscriptSizing="dynamic" class="odo-search">
        <mat-icon matIconPrefix svgIcon="search"></mat-icon>
        <input matInput type="search" [placeholder]="i18n.t('searchPoi')" [attr.aria-label]="i18n.t('searchPoi')" [value]="q()" (input)="q.set($any($event.target).value)" autocomplete="off" />
      </mat-form-field>
      <odo-filter-chips [chips]="chips()" [selected]="state.cats()" [label]="i18n.t('tabPois')"
        (toggle)="toggle($any($event))" (solo)="state.cats.set(single($any($event)))" (all)="all($event)" />
    </div>
    <mat-divider></mat-divider>
    <cdk-virtual-scroll-viewport [itemSize]="ITEM" class="vlist">
      <mat-action-list>
        <!-- villages d'abord (on se repère par eux) : les toucher centre la carte dessus -->
        <button mat-list-item *cdkVirtualFor="let r of rows(); trackBy: trackId" [activated]="state.selectedId() === r.id"
          (click)="r.kind === 'place' ? goTo(r.item) : state.selectPoi(r.item)">
          <!-- un seul élément par bloc : chacun va dans sa place de la ligne Material (icône, titre, détail) -->
          @if (r.kind === 'place') { <mat-icon matListItemIcon svgIcon="home_pin"></mat-icon> }
          @else { <mat-icon matListItemIcon svgIcon="location_on" [style.color]="CATS[r.item.cat].color"></mat-icon> }
          @if (r.kind === 'place') { <span matListItemTitle>{{ state.placeTitle(r.item.p) }}</span> }
          @else { <span matListItemTitle>{{ state.poiTitle(r.item.p) }}@if (r.item.star) { ★ }@if (favs.has(r.item.id)) { ♥ }</span> }
          @if (r.kind === 'place') { <span matListItemLine>{{ i18n.t('village') }}</span> }
          @else { <span matListItemLine>{{ sub(r.item) }}</span> }
        </button>
      </mat-action-list>
    </cdk-virtual-scroll-viewport>
    @if (!rows().length && data.loaded()) { <p class="mat-body-medium tools">{{ i18n.t('noResult') }}</p> }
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
export class PoisTab {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  /** hauteur d'une ligne de liste Material à deux lignes (titre + détail) */
  protected readonly ITEM = 64;
  protected readonly data = inject(DataService);
  protected readonly favs = inject(FavoritesService);
  protected readonly CATS = CATS;
  protected readonly q = signal('');
  private readonly viewport = viewChild(CdkVirtualScrollViewport);

  constructor() {
    // la liste a été mesurée cachée ou à une autre hauteur (panneau glissant, mise en page) : on la remesure
    effect(() => {
      this.state.sheet(); this.state.paneOpen(); this.state.layout();
      if (this.state.tab() !== 'pois' || this.state.selection()) return;
      setTimeout(() => this.viewport()?.checkViewportSize()); setTimeout(() => this.viewport()?.checkViewportSize(), 400);
    });
  }

  protected readonly chips = computed<Chip[]>(() => {
    const counts = new Map<Cat, number>();
    for (const x of this.data.pois()) counts.set(x.cat, (counts.get(x.cat) ?? 0) + 1);
    return (Object.keys(CATS) as Cat[]).filter((k) => counts.has(k))
      .map((k) => ({ key: k, label: this.i18n.cat(k), color: CATS[k].color, count: counts.get(k)! }));
  });

  protected readonly list = computed(() => {
    const q = norm(this.q()), l = this.i18n.lang();
    return this.data.pois()
      .filter((x) => this.state.cats().has(x.cat) && (!q || norm([this.state.poiTitle(x.p), x.p['name'], x.p['name:sl'], x.p['name:it'],
        x.p['description'], this.i18n.cat(x.cat), this.state.poiKind(x), x.near?.['name'], x.near?.['name:sl'], x.near?.['name:it']].join(' ')).includes(q)))
      .map((x) => ({ x, title: this.state.poiTitle(x.p) }))
      .sort((a, b) => (+b.x.star - +a.x.star) || (a.x.p['name'] ? 0 : 1) - (b.x.p['name'] ? 0 : 1) || a.title.localeCompare(b.title, l))
      .map((e) => e.x);
  });

  /** Villages dont le nom correspond à la recherche (2 lettres au moins), les plus courts d'abord */
  protected readonly villages = computed(() => {
    const q = norm(this.q()).trim();
    if (q.length < 2) return [];
    return this.data.places().filter((v) => norm([v.p['name'], v.p['name:sl'], v.p['name:it']].join(' ')).includes(q))
      .sort((a, b) => a.p['name'].length - b.p['name'].length).slice(0, 5);
  });
  protected readonly rows = computed(() => [
    ...this.villages().map((item) => ({ kind: 'place' as const, id: item.id, item })),
    ...this.list().map((item) => ({ kind: 'poi' as const, id: item.id, item })),
  ]);
  /** Village choisi : la carte se centre dessus (sur téléphone, le panneau se ferme pour la montrer) */
  protected goTo(v: Place): void {
    this.state.clear();
    if (this.state.handset()) this.state.showPanel(false);
    this.state.map?.flyTo(v.lat, v.lon, 15);
  }

  protected sub(x: Poi): string {
    const title = this.state.poiTitle(x.p);
    const other = [x.p['name'], x.p['name:sl'], x.p['name:it']].find((n) => n && n !== title);
    return [this.state.poiKind(x), x.p['ele'] && `${Math.round(+x.p['ele'])} m`, other, this.state.nearText(x)].filter(Boolean).join(' · ');
  }
  protected trackId = (_: number, x: { id: string }) => x.id;

  protected toggle(k: Cat): void {
    const s = new Set(this.state.cats());
    if (s.has(k)) s.delete(k); else s.add(k);
    this.state.cats.set(s);
  }
  protected single(k: Cat): Set<Cat> { return new Set([k]); }
  protected all(on: boolean): void { this.state.cats.set(new Set(on ? this.chips().map((c) => c.key as Cat) : [])); }
}
