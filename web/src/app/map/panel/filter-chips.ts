import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipListboxChange, MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../../i18n/i18n.service';
import { MapStateService } from '../map-state.service';

export interface Chip { key: string; label: string; color: string; count: number; }

/**
 * Filtres (puces de filtre M3 à choix multiples) qui passent à la ligne, repliés sur deux lignes avec « Voir tout »,
 * puis « Tout masquer / Tout afficher ». Sur téléphone : une seule ligne qu'on fait défiler du doigt, terminée par
 * « Tout masquer / Tout afficher » (la liste garde la place). Double-clic sur un filtre : lui seul. La pastille
 * porte la couleur de la catégorie ou du réseau.
 */
@Component({
  selector: 'odo-filter-chips',
  imports: [MatChipsModule, MatButtonModule, MatIconModule],
  template: `
    <!-- téléphone : puces et « Tout masquer » sur une ligne qui défile ; ailleurs, puces repliées sur deux lignes -->
    <div [class.line]="state.handset()">
      <mat-chip-listbox #set multiple class="set" [class.open]="open() || state.handset()" [attr.aria-label]="label()" [value]="value()" (change)="change($event)">
        @for (c of chips(); track c.key) {
          <mat-chip-option [value]="c.key" (dblclick)="solo.emit(c.key)">
            @if (colored()) { <mat-icon matChipAvatar svgIcon="circle-fill" [style.color]="c.color"></mat-icon> }
            {{ c.label }} ({{ c.count }})
          </mat-chip-option>
        }
      </mat-chip-listbox>
      @if (state.handset()) {
        <button mat-button class="all" (click)="all.emit(!anyOn())">{{ i18n.t(anyOn() ? 'hideAll' : 'showAll') }}</button>
      }
    </div>
    @if (!state.handset()) {
      <div class="actions">
        @if (overflows() || open()) {
          <button mat-button (click)="open.update((v) => !v)" [attr.aria-expanded]="open()">
            <mat-icon [svgIcon]="open() ? 'keyboard_arrow_up' : 'keyboard_arrow_down'"></mat-icon>
            {{ i18n.t(open() ? 'fewerFilters' : 'moreFilters') }}</button>
        }
        <span class="spacer"></span>
        <button mat-button (click)="all.emit(!anyOn())">{{ i18n.t(anyOn() ? 'hideAll' : 'showAll') }}</button>
      </div>
    }
  `,
  // repliés : deux lignes de puces (2 × 48 px, marges comprises) ; dépliés : toutes
  styles: `
    :host { display: block; }
    .set:not(.open) { display: block; max-height: 96px; overflow: hidden; }
    .actions { display: flex; align-items: center; margin: 0 -12px; }
    .spacer { flex: 1; }
    // téléphone : une ligne qui défile, sans barre de défilement visible
    .line { display: flex; align-items: center; gap: 4px; overflow-x: auto; scrollbar-width: none; }
    .line::-webkit-scrollbar { display: none; }
    .line .set { flex: none; }
    // pas de jeton Material pour le retour à la ligne des chips : classe interne de MDC (à revoir après une mise à jour)
    .line .set ::ng-deep .mdc-evolution-chip-set__chips { flex-wrap: nowrap; }
    .all { flex: none; white-space: nowrap; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterChips {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  readonly chips = input.required<Chip[]>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly label = input('');
  /** pastille de couleur : seulement si la carte utilise ces couleurs (sinon elle ferait croire à un code) */
  readonly colored = input(true);
  readonly toggle = output<string>();
  readonly solo = output<string>();
  /** true : tout afficher ; false : tout masquer */
  readonly all = output<boolean>();
  /** dépliés (toutes les puces) ou repliés sur deux lignes */
  protected readonly open = signal(false);
  /** repliés, des puces sont cachées : on propose « Voir tout » */
  protected readonly overflows = signal(false);
  private readonly set = viewChild.required('set', { read: ElementRef });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.set().nativeElement as HTMLElement;
      const check = (): void => { if (!this.open()) this.overflows.set(el.scrollHeight > el.clientHeight + 1); };
      const ro = new ResizeObserver(check);
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
      check();
    });
  }

  protected readonly anyOn = computed(() => this.chips().some((c) => this.selected().has(c.key)));
  protected readonly value = computed(() => this.chips().map((c) => c.key).filter((k) => this.selected().has(k)));

  /** La puce cliquée est celle qui diffère entre l'ancienne et la nouvelle sélection. */
  protected change(e: MatChipListboxChange): void {
    const now = new Set<string>(e.value ?? []);
    const key = this.chips().map((c) => c.key).find((k) => now.has(k) !== this.selected().has(k));
    if (key) this.toggle.emit(key);
  }
}
