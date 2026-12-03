import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayerService } from '../../core/services/player.service';
import { TrackService } from '../../core/services/track.service';
import { DurationPipe } from '../../shared/pipes/duration.pipe';

/**
 * Route: /tracks/:slug
 * Thanks to withComponentInputBinding() in app.config.ts, the `:slug` route
 * param arrives as a normal input() — no ActivatedRoute subscription needed.
 */
@Component({
  selector: 'app-track-detail',
  imports: [RouterLink, DurationPipe],
  templateUrl: './track-detail.html',
  styleUrl: './track-detail.scss',
})
export class TrackDetail {
  protected readonly player = inject(PlayerService);

  readonly slug = input.required<string>();

  /**
   * Passes the slug() signal itself (not its value), so when the slug changes
   * (navigating from one track page to another) the request re-runs automatically.
   * React equivalent: useQuery({ queryKey: ['track', slug], ... }).
   */
  protected readonly trackResource = inject(TrackService).get(this.slug);
}
