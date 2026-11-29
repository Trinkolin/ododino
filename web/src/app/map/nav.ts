import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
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
 * Navigation entre les destinations de la carte, en composants Angular Material standard : liste de navigation
 * à gauche (tablette, ordinateur) ou onglets en bas (téléphone, icônes seules avec infobulle : les libellés ne
 * tiennent pas en largeur). Icône pleine pour la destination active.
 */
@Component({
  selector: 'odo-nav',
  imports: [MatIconModule, MatListModule, MatTabsModule, MatTooltipModule],
  template: `
    @if (state.handset()) {
      <nav mat-tab-nav-bar [attr.aria-label]="i18n.t('map')">
        @for (d of dests; track d.key) {
          <!-- téléphone : aucune destination active tant que le panneau du bas est fermé -->
          @let on = state.tab() === d.key && state.sheet() !== 'closed';
          <a mat-tab-link [active]="on" (click)="state.go(d.key)" [attr.aria-label]="i18n.t(d.label)"
            [matTooltip]="i18n.t(d.label)"><mat-icon [svgIcon]="on ? d.icon + '-fill' : d.icon"></mat-icon></a>
        }
      </nav>
    } @else {
      <mat-nav-list [attr.aria-label]="i18n.t('map')">
        @for (d of dests; track d.key) {
          @let on = state.tab() === d.key;
          <!-- liste de navigation Material : elle ne stylise que des liens ; sans adresse (la destination n'est pas dans l'URL) -->
          <a mat-list-item role="button" tabindex="0" [activated]="on" [attr.aria-current]="on ? 'page' : null" (click)="state.go(d.key)"
            (keydown.enter)="state.go(d.key)" (keydown.space)="$event.preventDefault(); state.go(d.key)">
            <mat-icon matListItemIcon [svgIcon]="on ? d.icon + '-fill' : d.icon"></mat-icon>
            <span matListItemTitle>{{ i18n.t(d.label) }}</span>
          </a>
        }
      </mat-nav-list>
    }
  `,
  styles: `:host { display: block; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Nav {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  protected readonly dests = DESTINATIONS;
}
