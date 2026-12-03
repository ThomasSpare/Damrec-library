import { Injectable } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { Track } from '../models/track.model';

export interface TrackQuery {
  q: string;
  mood: string | null;
  bpmMin: number;
  bpmMax: number;
}

export const BPM_LIMITS = { min: 0, max: 200 } as const;

/** No filters: every track. */
export const EMPTY_QUERY: TrackQuery = { q: '', mood: null, bpmMin: BPM_LIMITS.min, bpmMax: BPM_LIMITS.max };

/**
 * All track-related API calls live here, so components never hard-code URLs.
 *
 * httpResource() ≈ useQuery() from TanStack Query: it fetches as soon as it's created and
 * exposes value(), isLoading(), error() and reload() as signals. Its URL/params function is
 * reactive: when a signal it reads changes, it fetches again — and cancels the request still
 * in flight (what RxJS calls switchMap), so a slow old response can never overwrite a newer one.
 *
 * search() and get() must be called in an "injection context" — e.g. a component field
 * initializer — just like React hooks must be called at the top of a component.
 */
@Injectable({ providedIn: 'root' })
export class TrackService {
  /** Moods for the filter chips. Loaded once and shared by the whole app. */
  private readonly moodsResource = httpResource<string[]>(() => '/api/moods', { defaultValue: [] });
  readonly moods = this.moodsResource.value;

  /** Call after uploading or deleting tracks, since the set of moods may have changed. */
  reloadMoods(): void {
    this.moodsResource.reload();
  }

  /** Tracks matching a query. Re-fetches whenever query() changes. */
  search(query: () => TrackQuery) {
    return httpResource<Track[]>(
      () => ({ url: '/api/tracks', params: queryToParams(query()) }),
      { defaultValue: [] },
    );
  }

  /** A single track. Re-fetches whenever slug() changes. */
  get(slug: () => string) {
    return httpResource<Track>(() => `/api/tracks/${encodeURIComponent(slug())}`);
  }
}

/**
 * Only filters that are actually set: ?q=dark&bpmMin=60 rather than ?q=&mood=&bpmMin=0…
 * Used for both the API request and the page URL, so the two always use the same names.
 */
export function queryToParams(query: TrackQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (query.q.trim()) params['q'] = query.q.trim();
  if (query.mood) params['mood'] = query.mood;
  if (query.bpmMin > BPM_LIMITS.min) params['bpmMin'] = query.bpmMin;
  if (query.bpmMax < BPM_LIMITS.max) params['bpmMax'] = query.bpmMax;
  return params;
}
