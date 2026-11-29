import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatRippleModule } from '@angular/material/core';
import { I18nService } from '../i18n/i18n.service';
import { MapStateService, Tab } from './map-state.service';
import { ROUTE_PLANNER } from './config';

const ALL_DESTINATIONS: { key: Tab; icon: string; label: string }[] = [
  { key: 'discover', icon: 'explore', label: 'tabDiscover' },
  { key: 'pois', icon: 'location_on', label: 'tabPois' },
  { key: 'trails', icon: 'hiking', label: 'tabTrails' },
  { key: 'route', icon: 'route', label: 'tabRoute' },
  { key: 'offline', icon: 'download', label: 'offline' },
];
export const DESTINATIONS = ALL_DESTINATIONS.filter((d) => ROUTE_PLANNER || d.key !== 'route');

/**
 * Navigation Material 3 entre les 5 destinations de la carte : rail à gauche (tablette, ordinateur) ou barre
 * en bas (téléphone, classe « bar » posée par la page). Angular Material n'a pas ce composant : boutons natifs, ondulation Material et jetons
 * système M3 (--mat-sys-*) uniquement. Icône pleine et indicateur en pilule pour la destination active.
 */
@Component({
  selector: 'odo-nav',
  imports: [MatIconModule, MatRippleModule],
  template: `
    <nav [attr.aria-label]="i18n.t('map')">
      @for (d of dests; track d.key) {
        <!-- téléphone : aucune destination active tant que le panneau du bas est fermé -->
        @let on = state.tab() === d.key && (!state.handset() || state.sheet() !== 'closed');
        <button type="button" class="item" [class.on]="on" [attr.aria-current]="on ? 'page' : null" (click)="state.go(d.key)">
          <span class="ind" matRipple><mat-icon [svgIcon]="on ? d.icon + '-fill' : d.icon"></mat-icon></span>
          <span class="lbl">{{ i18n.t(d.label) }}</span>
        </button>
      }
    </nav>
  `,
  styles: `
    :host { display: block; background: var(--mat-sys-surface); }
    :host(.bar) { background: var(--mat-sys-surface-container); }
    nav { display: flex; flex-direction: column; align-items: stretch; gap: 12px; padding: 12px 0; width: 80px; }
    :host(.bar) nav { flex-direction: row; gap: 0; width: auto; padding: 12px 0 16px; }
    .item {
      flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 0; border: 0;
      background: none; cursor: pointer; color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium); -webkit-tap-highlight-color: transparent;
    }
    .ind {
      position: relative; overflow: hidden; display: grid; place-items: center;
      width: 56px; height: 32px; border-radius: var(--mat-sys-corner-full);
    }
    .item:hover .ind { background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent); }
    .on { color: var(--mat-sys-on-surface); font-weight: 700; }
    .on .ind { background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); }
    .item:focus { outline: none; }
    .item:focus-visible .ind { outline: 2px solid var(--mat-sys-secondary); outline-offset: 2px; }
    .lbl { text-align: center; padding: 0 2px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Nav {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  protected readonly dests = DESTINATIONS;
}
