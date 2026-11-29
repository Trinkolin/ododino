import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatListModule } from '@angular/material/list';
import { MatCardModule } from '@angular/material/card';
import { I18nService } from '../i18n/i18n.service';
import { ElevationProfile } from '../geo/elevation-profile';
import { ProfilePoints } from '../geo/geo';
import { MatIconModule } from '@angular/material/icon';
import { hm, noteUrl, safeUrl } from './config';
import { Trail } from './data.service';
import { MapStateService } from './map-state.service';
import { packFetch } from '../offline/pack';

const profiles = new Map<string, Promise<ProfilePoints | null>>();
/** Profil d'altitude d'un sentier (data/profiles/<id>.json, calculé par tools/enrich_trails.py), chargé une fois. */
function loadProfile(rid: string): Promise<ProfilePoints | null> {
  if (!profiles.has(rid)) {
    const p = packFetch(`data/profiles/${rid}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    profiles.set(rid, p);
    p.then((v) => { if (!v) profiles.delete(rid); }); // sans réseau ni pack : nouvel essai plus tard
  }
  return profiles.get(rid)!;
}

/** Détail d'un sentier (dans le panneau, sous l'en-tête de SelectionCard) : chiffres, profil d'altitude, description, GPX, liens. */
@Component({
  selector: 'odo-trail-detail',
  imports: [MatButtonModule, MatCardModule, MatDividerModule, MatListModule, ElevationProfile, MatIconModule],
  template: `
    @let t = trail();
    @let st = t.p['stats'];
    <mat-list>
      <mat-list-item><span matListItemTitle>{{ i18n.num(st ? st.km : t.km, 1) }} km</span><span matListItemLine>{{ i18n.t('length') }}</span></mat-list-item>
      @if (t.p['duration']) {
        <mat-list-item><span matListItemTitle>{{ caiDuration() }}</span><span matListItemLine>{{ i18n.t('durationCai') }}</span></mat-list-item>
      } @else if (st) {
        <mat-list-item><span matListItemTitle>{{ hm(st.minutes) }}</span><span matListItemLine>{{ i18n.t('timeEst') }}</span></mat-list-item>
      }
      <mat-list-item><span matListItemTitle>{{ state.diffText(t.p) }}</span><span matListItemLine>{{ i18n.t('difficulty') }}</span></mat-list-item>
      @if (st) {
        <mat-list-item><span matListItemTitle>+{{ i18n.num(st.gain) }} m / −{{ i18n.num(st.loss) }} m</span><span matListItemLine>{{ i18n.t('ascent') }} / {{ i18n.t('descent') }}</span></mat-list-item>
        <mat-list-item><span matListItemTitle>{{ i18n.num(st.min) }} – {{ i18n.num(st.max) }} m</span><span matListItemLine>{{ i18n.t('altRange') }}</span></mat-list-item>
      }
      @if (t.p['from']) { <mat-list-item><span matListItemTitle>{{ t.p['from'] }}</span><span matListItemLine>{{ i18n.t('from') }}</span></mat-list-item> }
      @if (t.p['to']) { <mat-list-item><span matListItemTitle>{{ t.p['to'] }}</span><span matListItemLine>{{ i18n.t('to') }}</span></mat-list-item> }
    </mat-list>
    <div class="odo-stack body">
      @if (profile(); as pr) {
        <odo-elevation-profile [pr]="pr" [color]="state.trailColor(t)" (hover)="state.map?.showPoint($event, state.trailColor(t))" />
      } @else if (!t.p['ordered']) {
        <p class="mat-body-small">{{ i18n.t('profileNA') }}</p>
      }
      @if (t.p['description']) { <p class="mat-body-large">{{ t.p['description'] }}</p> }
      <!-- Avant de partir : l'état du sentier (fermeture, éboulement) et la météo ne sont pas connus ici ; liens vers
           ceux qui les publient. De simples liens : rien n'est envoyé tant qu'on ne clique pas. -->
      <mat-card appearance="outlined">
        <mat-card-content class="odo-stack before">
          <h3 class="mat-title-medium odo-flush">{{ i18n.t('beforeGo') }}</h3>
          <p class="mat-body-medium">{{ i18n.t('beforeGoText') }}</p>
        </mat-card-content>
        <mat-nav-list>
          <a mat-list-item href="https://www.meteo.fvg.it/" target="_blank" rel="noopener">
            <mat-icon matListItemIcon svgIcon="partly_cloudy_day"></mat-icon>
            <span matListItemTitle>{{ i18n.t('beforeGoMeteo') }}</span><span matListItemLine>ARPA FVG · meteo.fvg.it</span></a>
          <a mat-list-item href="https://organizzazione.cai.it/sez-val-natisone/" target="_blank" rel="noopener">
            <mat-icon matListItemIcon svgIcon="hiking"></mat-icon>
            <span matListItemTitle>{{ i18n.t('beforeGoCai') }}</span><span matListItemLine>CAI · Sezione Val Natisone</span></a>
          <a mat-list-item href="tel:112">
            <mat-icon matListItemIcon svgIcon="call"></mat-icon>
            <span matListItemTitle>112</span><span matListItemLine>{{ i18n.t('emergency') }}</span></a>
        </mat-nav-list>
      </mat-card>
    </div>
    <mat-divider></mat-divider>
    <div class="odo-row links">
      <a mat-button [href]="'data/gpx/' + rid() + '.gpx'" [attr.download]="'ododino-' + fileName() + '.gpx'" (click)="gpx($event)">
        <mat-icon svgIcon="download"></mat-icon> {{ i18n.t('gpx') }}</a>
      <a mat-button [href]="'https://www.openstreetmap.org/' + t.id" target="_blank" rel="noopener"><mat-icon svgIcon="open_in_new"></mat-icon> {{ i18n.t('viewOsm') }}</a>
      @if (web()) { <a mat-button [href]="web()" target="_blank" rel="noopener noreferrer"><mat-icon svgIcon="language"></mat-icon> {{ i18n.t('website') }}</a> }
      <a mat-button [href]="report()" target="_blank" rel="noopener"><mat-icon svgIcon="flag"></mat-icon> {{ i18n.t('report') }}</a>
    </div>
  `,
  styles: `:host { display: block; } .links { padding: 8px; } .before { padding-bottom: 0; gap: 4px; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrailDetail {
  protected readonly i18n = inject(I18nService);
  protected readonly state = inject(MapStateService);
  readonly trail = input.required<Trail>();
  protected readonly hm = hm;
  protected readonly profile = signal<ProfilePoints | null>(null);
  protected readonly rid = computed(() => this.trail().id.split('/')[1]);
  protected readonly fileName = computed(() => String(this.trail().p['ref'] || this.rid()).replace(/[^\w-]+/g, '_'));
  protected readonly web = computed(() => safeUrl(this.trail().p['website']));
  /** Durée du CAI (« 3:30 ») en « 3 h 30 » */
  protected readonly caiDuration = computed(() => String(this.trail().p['duration']).replace(/^0?(\d+):(\d\d).*/, '$1 h $2'));

  constructor() {
    effect(() => {
      const t = this.trail();
      this.profile.set(null);
      if (t.p['ordered']) loadProfile(this.rid()).then((pr) => { if (this.trail() === t) this.profile.set(pr); });
    });
  }

  /** « Signaler une erreur » : une note OSM au milieu du sentier */
  /** Sans réseau, le lien ne mène nulle part : le GPX est alors lu dans le pack hors ligne. */
  protected async gpx(ev: MouseEvent): Promise<void> {
    if (navigator.onLine) return;
    ev.preventDefault();
    const res = await packFetch(`data/gpx/${this.rid()}.gpx`).catch(() => null);
    if (!res?.ok) return;
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `ododino-${this.fileName()}.gpx` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  protected report(): string {
    const part = this.trail().coords[0], mid = part[Math.floor(part.length / 2)];
    return noteUrl(mid[1], mid[0]);
  }
}
