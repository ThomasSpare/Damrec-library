import { Injectable, computed, signal } from '@angular/core';
import { MOCK_TRACKS } from '../data/mock-tracks';
import { Track } from '../models/track.model';

/**
 * Owns the track catalog. `providedIn: 'root'` = one shared instance for the
 * whole app (a singleton) — the Angular answer to React Context + a store.
 *
 * Phase 4 swaps the mock array for an HTTP call to the FastAPI backend;
 * components won't need to change because they only read these signals.
 */
@Injectable({ providedIn: 'root' })
export class TrackService {
  private readonly _tracks = signal<Track[]>(MOCK_TRACKS);

  /** Read-only view so components can't mutate the catalog directly. */
  readonly tracks = this._tracks.asReadonly();

  /** Every mood used in the catalog, for the filter chips. */
  readonly allMoods = computed(() =>
    [...new Set(this._tracks().flatMap((t) => t.moods))].sort(),
  );

  bySlug(slug: string): Track | undefined {
    return this._tracks().find((t) => t.slug === slug);
  }
}
