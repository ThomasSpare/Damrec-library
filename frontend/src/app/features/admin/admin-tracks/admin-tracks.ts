import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/admin/admin-api';
import { AdminAuth } from '../../../core/admin/admin-auth';
import { Track } from '../../../core/models/track.model';
import { EMPTY_QUERY, TrackService } from '../../../core/services/track.service';
import { DurationPipe } from '../../../shared/pipes/duration.pipe';

/** /admin — list of all tracks with delete buttons. */
@Component({
  selector: 'app-admin-tracks',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [RouterLink, DurationPipe],
  templateUrl: './admin-tracks.html',
  styleUrls: ['../admin.scss', './admin-tracks.scss'],
})
export class AdminTracks {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  private readonly trackService = inject(TrackService);

  protected readonly results = this.trackService.search(() => EMPTY_QUERY);
  protected readonly deletingId = signal<number | null>(null);

  protected delete(track: Track): void {
    if (!confirm(`Delete "${track.title}"? Its audio files are deleted too.`)) return;
    this.deletingId.set(track.id);
    // HttpClient Observables are "cold": nothing is sent until you subscribe().
    this.api.deleteTrack(track.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.results.reload();
        this.trackService.reloadMoods();
      },
      error: () => {
        this.deletingId.set(null);
        alert('Could not delete the track.');
      },
    });
  }

  protected logout(): void {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
