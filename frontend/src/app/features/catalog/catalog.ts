import { Component, computed, inject, signal } from '@angular/core';
import { PlayerService } from '../../core/services/player.service';
import { TrackService } from '../../core/services/track.service';
import { TrackCard } from '../../shared/components/track-card/track-card';


/**
 * "Smart"/container page: injects services, owns filter state, passes data to cards.
 */
@Component({
  selector: 'app-catalog',
  imports: [TrackCard],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
})
export class Catalog {
  private readonly trackService = inject(TrackService);
  protected readonly player = inject(PlayerService);

  protected readonly moods = this.trackService.allMoods;
  protected readonly search = signal('');
  protected readonly selectedMood = signal<string | null>(null);
  protected readonly bpmRange = signal<[number, number]>([0, 100]);

  /** Re-computes automatically whenever search, selectedMood or the catalog changes. */
  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const mood = this.selectedMood();
    const [bpmMin, bpmMax] = this.bpmRange();
    return this.trackService.tracks().filter(
      (t) =>
        (!mood || t.moods.includes(mood)) &&
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) &&
        t.bpm >= bpmMin &&
        t.bpm <= bpmMax,
    );
  });

  protected toggleMood(mood: string): void {
    this.selectedMood.update((current) => (current === mood ? null : mood));
  }
}
