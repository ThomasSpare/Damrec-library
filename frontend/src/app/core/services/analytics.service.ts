import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Track, TrackVersion } from '../models/track.model';

/** Set in localStorage on admin login: this browser is never counted (that's you). */
export const IGNORE_KEY = 'damrec-ignore-analytics';
/** Set in sessionStorage on the first page of a visit. */
const VISIT_KEY = 'damrec-visit';

type EventKind = 'pageview' | 'play' | 'complete';

/**
 * Reports page views and preview plays to /api/nav. No cookies: the server makes an
 * anonymous daily visitor id and looks up the location from the IP, then forgets the IP.
 *
 * React: like a <Analytics /> component with useEffect(() => …, [location]) — but a
 * service, because the player (not a component) also reports events.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Call once, from the root component. */
  start(): void {
    this.router.events
      .pipe(
        // Router events are a stream of everything the router does; we only want "page shown".
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((e) => this.pageview(e.urlAfterRedirects));
  }

  play(track: Track, version: TrackVersion): void {
    this.send('play', { track: track.slug, version: version.label });
  }

  complete(track: Track, version: TrackVersion): void {
    this.send('complete', { track: track.slug, version: version.label });
  }

  private pageview(url: string): void {
    if (url.startsWith('/admin')) return;
    const entry = !sessionStorage.getItem(VISIT_KEY);
    if (!entry) {
      this.send('pageview', { path: url });
      return;
    }
    sessionStorage.setItem(VISIT_KEY, '1');
    // Only the first page of a visit says where the visitor came from.
    const params = new URLSearchParams(location.search);
    this.send('pageview', {
      path: url,
      entry: true,
      referrer: document.referrer || null,
      utmSource: params.get('utm_source') ?? params.get('ref'),
      utmMedium: params.get('utm_medium'),
      utmCampaign: params.get('utm_campaign'),
    });
  }

  private send(kind: EventKind, data: Record<string, unknown>): void {
    if (localStorage.getItem(IGNORE_KEY)) return;
    const body = {
      kind,
      path: this.router.url,
      language: navigator.language,
      screenWidth: screen.width,
      ...data,
    };
    // Fire and forget: analytics must never break the shop (e.g. blocked by an ad blocker).
    this.http.post('/api/nav', body).subscribe({ error: () => {} });
  }
}
