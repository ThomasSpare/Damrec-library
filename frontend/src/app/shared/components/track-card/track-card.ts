import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Track } from '../../../core/models/track.model';
import { DurationPipe } from '../../pipes/duration.pipe';
import { MoodChip } from '../mood-chip/mood-chip';

/**
 * "Dumb"/presentational component: data in via inputs, events out via outputs.
 *   input()  ≈ props
 *   output() ≈ callback props (onPlay) — parent listens with (play)="..."
 */
@Component({
  selector: 'app-track-card',
  imports: [RouterLink, DurationPipe, MoodChip],
  templateUrl: './track-card.html',
  styleUrl: './track-card.scss',
})
export class TrackCard {
  readonly track = input.required<Track>();
  readonly playing = input(false);
  readonly play = output<Track>();
}
