import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { AnalyticsStats, IgnoredIps, TopRow } from '../../../core/models/analytics.model';
import { IGNORE_KEY } from '../../../core/services/analytics.service';
import { StatList, StatRow } from './stat-list';

const RANGES = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '12 months' },
];

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

/** "SE" → "🇸🇪": each letter maps to a "regional indicator" character; together they render as a flag. */
function flag(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

export function countryName(code: string | null): string {
  if (!code) return 'Unknown';
  try {
    return `${flag(code)} ${regionNames.of(code) ?? code}`;
  } catch {
    return code;
  }
}

function languageName(tag: string): string {
  try {
    return languageNames.of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** /admin/analytics — where visitors come from and what they listen to. */
@Component({
  selector: 'app-analytics-page',
  host: { class: 'page-panel' },
  imports: [RouterLink, StatList, DatePipe, DecimalPipe],
  templateUrl: './analytics-page.html',
  styleUrls: ['../admin.scss', './analytics-page.scss'],
})
export class AnalyticsPage {
  private readonly http = inject(HttpClient);

  protected readonly ranges = RANGES;
  protected readonly days = signal(30);

  // Re-fetches automatically whenever days() changes (React: useQuery with days in the key).
  protected readonly stats = httpResource<AnalyticsStats>(() => ({
    url: '/api/admin/analytics',
    params: { days: this.days() },
  }));
  protected readonly ignored = httpResource<IgnoredIps>(() => '/api/admin/analytics/ignored-ips');

  protected readonly browserIgnored = signal(localStorage.getItem(IGNORE_KEY) !== null);
  protected readonly ipBusy = signal(false);

  constructor() {
    // Refresh every minute while the page is open. takeUntilDestroyed stops it when
    // you leave the page (React: the cleanup function returned from useEffect).
    interval(60_000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.stats.reload());
  }

  // --- data shaped for the lists (computed: recalculated only when stats change) ---
  private readonly s = computed(() => (this.stats.hasValue() ? this.stats.value() : null));

  private list(pick: (s: AnalyticsStats) => TopRow[], map: (r: TopRow) => Omit<StatRow, 'count'>) {
    return computed<StatRow[]>(() => {
      const s = this.s();
      return s ? pick(s).map((r) => ({ ...map(r), count: r.count })) : [];
    });
  }

  protected readonly sources = this.list((s) => s.sources, (r) => ({ label: r.values[0]! }));
  protected readonly referrers = this.list((s) => s.referrers, (r) => ({ label: r.values[0]! }));
  protected readonly campaigns = this.list((s) => s.campaigns, (r) => ({
    label: r.values[0]!,
    sub: r.values.slice(1).filter(Boolean).join(' / '),
  }));
  protected readonly countries = this.list((s) => s.countries, (r) => ({ label: countryName(r.values[0]) }));
  protected readonly regions = this.list((s) => s.regions, (r) => ({ label: r.values[0]!, sub: r.values[1] }));
  protected readonly cities = this.list((s) => s.cities, (r) => ({
    label: r.values[0]!,
    sub: countryName(r.values[1]),
  }));
  protected readonly pages = this.list((s) => s.pages, (r) => ({ label: r.values[0]! }));
  protected readonly entryPages = this.list((s) => s.entryPages, (r) => ({ label: r.values[0]! }));
  protected readonly versions = this.list((s) => s.versions, (r) => ({ label: r.values[0]! }));
  protected readonly browsers = this.list((s) => s.browsers, (r) => ({ label: r.values[0]! }));
  protected readonly oses = this.list((s) => s.os, (r) => ({ label: r.values[0]! }));
  protected readonly devices = this.list((s) => s.devices, (r) => ({
    label: r.values[0]!.charAt(0).toUpperCase() + r.values[0]!.slice(1),
  }));
  protected readonly languages = this.list((s) => s.languages, (r) => ({
    label: languageName(r.values[0]!),
    sub: r.values[0],
  }));
  protected readonly tracks = computed<StatRow[]>(() =>
    (this.s()?.tracks ?? []).map((t) => ({
      label: t.values[0]!,
      count: t.count,
      extra: `${t.listeners} ${t.listeners === 1 ? 'listener' : 'listeners'} · ${t.completes} to the end`,
    })),
  );

  /** Bar chart: heights relative to the busiest day. */
  protected readonly chart = computed(() => {
    const daily = this.s()?.daily ?? [];
    const max = Math.max(1, ...daily.map((d) => Math.max(d.visitors, d.plays)));
    return daily.map((d) => ({ ...d, vh: (d.visitors / max) * 100, ph: (d.plays / max) * 100 }));
  });

  protected readonly countryName = countryName;

  // --- your own visits -------------------------------------------------------------
  protected toggleBrowser(): void {
    if (this.browserIgnored()) localStorage.removeItem(IGNORE_KEY);
    else localStorage.setItem(IGNORE_KEY, '1');
    this.browserIgnored.set(!this.browserIgnored());
  }

  protected ignoreCurrentIp(): void {
    const label = prompt('A name for this place (e.g. "Home", "Studio"):', 'Home');
    if (label === null) return;
    this.ipBusy.set(true);
    this.http.post('/api/admin/analytics/ignored-ips', { label }).subscribe({
      next: () => this.afterIpChange(),
      error: () => this.afterIpChange('Could not add the IP address.'),
    });
  }

  protected removeIp(ip: string): void {
    this.ipBusy.set(true);
    this.http.delete('/api/admin/analytics/ignored-ips', { params: { ip } }).subscribe({
      next: () => this.afterIpChange(),
      error: () => this.afterIpChange('Could not remove the IP address.'),
    });
  }

  private afterIpChange(error?: string): void {
    this.ipBusy.set(false);
    if (error) alert(error);
    this.ignored.reload();
  }
}
