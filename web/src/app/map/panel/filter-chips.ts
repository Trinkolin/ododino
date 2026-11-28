import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipListboxChange, MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { I18nService } from '../../i18n/i18n.service';

export interface Chip { key: string; label: string; color: string; count: number; }

/**
 * Filtres (puces de filtre M3 à choix multiples) sur une ligne qu'on fait défiler, suivie de « Tout masquer / Tout afficher ».
 * Double-clic sur un filtre : lui seul. La pastille porte la couleur de la catégorie ou du réseau.
 */
@Component({
  selector: 'odo-filter-chips',
  imports: [MatChipsModule, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="line">
      <mat-chip-listbox multiple class="row" [attr.aria-label]="label()" [value]="value()" (change)="change($event)">
        @for (c of chips(); track c.key) {
          <mat-chip-option [value]="c.key" (dblclick)="solo.emit(c.key)">
            <mat-icon matChipAvatar svgIcon="circle-fill" [style.color]="c.color"></mat-icon>
            {{ c.label }} ({{ c.count }})
          </mat-chip-option>
        }
      </mat-chip-listbox>
      <button mat-icon-button (click)="all.emit(!anyOn())" [matTooltip]="i18n.t(anyOn() ? 'hideAll' : 'showAll')"
        [attr.aria-label]="i18n.t(anyOn() ? 'hideAll' : 'showAll')">
        <mat-icon [svgIcon]="anyOn() ? 'visibility_off' : 'visibility'"></mat-icon></button>
    </div>
  `,
  // une seule ligne : puces de filtre M3 qu'on fait défiler, puis « Tout masquer / Tout afficher »
  styles: `
    :host { display: block; }
    .line { display: flex; align-items: center; gap: 4px; }
    .row { flex: 1; min-width: 0; }
    .row ::ng-deep .mdc-evolution-chip-set__chips {
      flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;
      // bords fondus : on voit que la rangée continue et qu'elle défile
      mask-image: linear-gradient(to right, transparent 0, #000 12px, #000 calc(100% - 32px), transparent 100%);
      padding: 0 24px 0 4px;
    }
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
