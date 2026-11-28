import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { I18nService } from '../i18n/i18n.service';
import { CATS, Cat, DIFF, Diff, NETS, Net } from './config';
import { DataService } from './data.service';
import { MapStateService } from './map-state.service';

/**
 * Légende des sentiers et des lieux : petit bouton flottant (colonne d'outils de la carte) qui ouvre un menu, avec le choix
 * de la couleur : difficulté (par défaut) ou réseau.
 */
@Component({
  selector: 'odo-legend',
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatListModule, MatMenuModule, MatTooltipModule],
  template: `
    <button mat-mini-fab [matMenuTriggerFor]="menu" [matTooltip]="i18n.t('legend')" matTooltipPosition="left"
      [attr.aria-label]="i18n.t('legend')"><mat-icon svgIcon="legend_toggle"></mat-icon></button>
    <mat-menu #menu="matMenu" xPosition="before">
      <!-- le menu reste ouvert quand on change de couleur -->
      <div class="box" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
        <!-- seulement ce que montre la carte : pas de lieux sur « Sentiers », seulement les lieux sur « Lieux » -->
        @if (state.mapFocus() !== 'pois') {
        <div class="mat-title-small head">{{ i18n.t('tabTrails') }}</div>
        <mat-button-toggle-group hideSingleSelectionIndicator [value]="state.colorBy()" (change)="state.colorBy.set($event.value)"
          [attr.aria-label]="i18n.t('legend')">
          <mat-button-toggle value="diff">{{ i18n.t('byDiff') }}</mat-button-toggle>
          <mat-button-toggle value="net">{{ i18n.t('byNet') }}</mat-button-toggle>
        </mat-button-toggle-group>
        <mat-list>
          @for (r of rows(); track r.label) {
            <mat-list-item><mat-icon matListItemIcon svgIcon="remove" [style.color]="r.color"></mat-icon><span matListItemTitle>{{ r.label }}</span></mat-list-item>
          }
        </mat-list>
        }
        @if (state.mapFocus() !== 'trails') {
        <div class="mat-title-small head">{{ i18n.t('tabPois') }}</div>
        <mat-list>
          @for (c of cats(); track c.key) {
            <mat-list-item><mat-icon matListItemIcon svgIcon="circle-fill" [style.color]="c.color"></mat-icon><span matListItemTitle>{{ c.label }}</span></mat-list-item>
          }
        </mat-list>
        }
      </div>
    </mat-menu>
  `,
  styles: `.box { padding: 8px 8px 0; } .head { padding: 12px 8px 8px; color: var(--mat-sys-on-surface-variant); }
    mat-list-item { --mat-list-list-item-one-line-container-height: 40px; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Legend {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  private readonly data = inject(DataService);
  /** catégories de lieux présentes dans les données, avec la couleur de leur pastille */
  protected readonly cats = computed(() => {
    const present = new Set(this.data.pois().map((x) => x.cat));
    return (Object.keys(CATS) as Cat[]).filter((k) => present.has(k)).map((k) => ({ key: k, color: CATS[k].color, label: this.i18n.cat(k) }));
  });
  protected readonly rows = computed(() => (this.state.colorBy() === 'diff'
    ? (Object.keys(DIFF) as Diff[]).map((k) => ({ color: DIFF[k], label: this.i18n.t('diff_' + k) }))
    : (Object.keys(NETS) as Net[]).map((k) => ({ color: NETS[k].color, label: this.i18n.t('nets.' + k) }))));

}
