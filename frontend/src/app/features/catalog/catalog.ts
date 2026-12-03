import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, filter } from 'rxjs';
import { Track } from '../../core/models/track.model';
import { PlayerService } from '../../core/services/player.service';
import {
  BPM_LIMITS,
  TrackQuery,
  TrackService,
  queryToParams,
} from '../../core/services/track.service';
import { MoodChip } from '../../shared/components/mood-chip/mood-chip';
import { TrackCard } from '../../shared/components/track-card/track-card';

/**
 * The catalog page. Data flow:
 *
 *   user types/drags/clicks ──► URL query params (?q=dark&mood=Ambient&bpmMin=60)
 *                                      │  withComponentInputBinding()
 *                                      ▼
 *                              input()s: q, mood, bpmMin, bpmMax
 *                                      │  computed()
 *                                      ▼
 *                              query() ──► httpResource ──► GET /api/tracks?...
 *
 * The URL is the single source of truth, so filtered views can be bookmarked and shared,
 * and the browser's Back button undoes a mood click.
 */
@Component({
  selector: 'app-catalog',
  imports: [TrackCard, MoodChip],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
})
export class Catalog {
  private readonly router = inject(Router);
  private readonly trackService = inject(TrackService);
  protected readonly player = inject(PlayerService);
  protected readonly limits = BPM_LIMITS;
  protected readonly moods = this.trackService.moods;

  // --- 1. URL query params arrive as inputs (missing params arrive as undefined) ---
  readonly q = input('', { transform: (v: string | undefined) => v ?? '' });
  readonly mood = input<string | null, string | undefined>(null, { transform: (v) => v || null });
  readonly bpmMin = input(BPM_LIMITS.min, { transform: toBpm(BPM_LIMITS.min) });
  readonly bpmMax = input(BPM_LIMITS.max, { transform: toBpm(BPM_LIMITS.max) });

  // --- 2. Combine them into one query; the resource re-fetches whenever it changes ---
  protected readonly query = computed<TrackQuery>(() => ({
    q: this.q(),
    mood: this.mood(),
    bpmMin: this.bpmMin(),
    bpmMax: this.bpmMax(),
  }));
  protected readonly results = this.trackService.search(this.query);
  protected readonly hasFilters = computed(() => Object.keys(queryToParams(this.query())).length > 0);

  /**
   * linkedSignal = a signal that resets whenever its source changes, but in between can be
   * set freely. Here: keep showing the previous results while new ones load, instead of
   * flashing an empty grid on every filter change. (value() is not readable in the error state,
   * so check hasValue() first.)
   */
  protected readonly tracks = linkedSignal<{ value: Track[]; loading: boolean }, Track[]>({
    source: () => ({
      value: this.results.hasValue() ? this.results.value() : [],
      loading: this.results.isLoading(),
    }),
    computation: (src, previous) => (src.loading && previous ? previous.value : src.value),
  });

  // --- 3. "Draft" values: update instantly while typing/dragging, reset when the URL changes ---
  protected readonly searchDraft = linkedSignal(() => this.q());
  protected readonly bpmMinDraft = linkedSignal(() => this.bpmMin());
  protected readonly bpmMaxDraft = linkedSignal(() => this.bpmMax());
  protected readonly bpmLow = computed(() => Math.min(this.bpmMinDraft(), this.bpmMaxDraft()));
  protected readonly bpmHigh = computed(() => Math.max(this.bpmMinDraft(), this.bpmMaxDraft()));

  // --- 4. RxJS: debounce fast-firing events before they touch the URL (and the API) ---
  // A Subject is an event stream you push values into, like an event emitter.
  private readonly searchInput = new Subject<string>();
  private readonly bpmInput = new Subject<void>();

  constructor() {
    this.searchInput
      .pipe(
        debounceTime(300), // wait until the user stops typing for 300 ms
        filter((q) => q.trim() !== this.q()), // skip if nothing actually changed
        takeUntilDestroyed(), // unsubscribe when the component is destroyed (≈ useEffect cleanup)
      )
      .subscribe((q) => this.updateUrl({ q: q.trim() }));

    this.bpmInput
      .pipe(debounceTime(200), takeUntilDestroyed())
      .subscribe(() => this.updateUrl({ bpmMin: this.bpmLow(), bpmMax: this.bpmHigh() }));
  }

  protected onSearch(value: string): void {
    this.searchDraft.set(value);
    this.searchInput.next(value);
  }

  protected onBpm(which: 'min' | 'max', value: number): void {
    (which === 'min' ? this.bpmMinDraft : this.bpmMaxDraft).set(value);
    this.bpmInput.next();
  }

  protected toggleMood(mood: string): void {
    // Not debounced, and pushes a history entry so Back undoes it.
    this.updateUrl({ mood: this.mood() === mood ? null : mood }, false);
  }

  protected clearFilters(): void {
    this.router.navigate([], { queryParams: {} });
  }

  protected reload(): void {
    this.results.reload();
  }

  /** Write the new filters to the URL. Everything downstream reacts on its own. */
  private updateUrl(change: Partial<TrackQuery>, replaceUrl = true): void {
    this.router.navigate([], {
      queryParams: queryToParams({ ...this.query(), ...change }),
      replaceUrl, // typing shouldn't create one history entry per keystroke
    });
  }
}

/** "120" → 120; missing or invalid → fallback; always within the allowed range. */
function toBpm(fallback: number) {
  return (value: string | undefined): number => {
    const n = Number(value);
    if (value === undefined || value === '' || !Number.isFinite(n)) return fallback;
    return Math.min(BPM_LIMITS.max, Math.max(BPM_LIMITS.min, Math.round(n)));
  };
}
