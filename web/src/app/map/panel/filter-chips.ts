import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipListboxChange, MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../../i18n/i18n.service';

export interface Chip { key: string; label: string; color: string; count: number; }

/**
 * Filtres (puces de filtre M3 à choix multiples) sur une rangée qu'on fait défiler, avec « Tout masquer / Tout afficher ».
 * Double-clic sur un filtre : lui seul. La pastille porte la couleur de la catégorie ou du réseau.
 */
@Component({
  selector: 'odo-filter-chips',
  imports: [MatChipsModule, MatButtonModule, MatIconModule],
  template: `
    <div class="head">
      <span class="mat-title-small">{{ i18n.t('filters') }} ({{ value().length }}/{{ chips().length }})</span>
      <button mat-button (click)="all.emit(!anyOn())">{{ i18n.t(anyOn() ? 'hideAll' : 'showAll') }}</button>
    </div>
    <mat-chip-listbox multiple class="row" [attr.aria-label]="label()" [value]="value()" (change)="change($event)">
      @for (c of chips(); track c.key) {
        <mat-chip-option [value]="c.key" (dblclick)="solo.emit(c.key)">
          <mat-icon matChipAvatar svgIcon="circle" [style.color]="c.color"></mat-icon>
          {{ c.label }} ({{ c.count }})
        </mat-chip-option>
      }
    </mat-chip-listbox>
  `,
  // rangée de puces qu'on fait défiler (puces de filtre M3) plutôt qu'un bloc sur plusieurs lignes
  styles: `
    :host { display: block; }
    .head { display: flex; align-items: center; justify-content: space-between; }
    .row ::ng-deep .mdc-evolution-chip-set__chips { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterChips {
  protected readonly i18n = inject(I18nService);
  readonly chips = input.required<Chip[]>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly label = input('');
  readonly toggle = output<string>();
  readonly solo = output<string>();
  /** true : tout afficher ; false : tout masquer */
  readonly all = output<boolean>();
  protected readonly anyOn = computed(() => this.chips().some((c) => this.selected().has(c.key)));
  protected readonly value = computed(() => this.chips().map((c) => c.key).filter((k) => this.selected().has(k)));

  /** La puce cliquée est celle qui diffère entre l'ancienne et la nouvelle sélection. */
  protected change(e: MatChipListboxChange): void {
    const now = new Set<string>(e.value ?? []);
    const key = this.chips().map((c) => c.key).find((k) => now.has(k) !== this.selected().has(k));
    if (key) this.toggle.emit(key);
  }
}
