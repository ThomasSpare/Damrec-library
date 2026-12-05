import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LicenceId } from '../../core/models/licence.model';
import { CartService } from '../../core/services/cart.service';
import { LicenceService } from '../../core/services/licence.service';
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
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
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
  protected readonly cart = inject(CartService);
  private readonly licenceService = inject(LicenceService);

  /** This track's cart entry, if it's in the cart. */
  protected readonly inCart = computed(() =>
    this.trackResource.hasValue() ? this.cart.find(this.trackResource.value().id) : undefined,
  );

  /** The stems checkbox: follows the cart if the track is in it, otherwise a local choice. */
  protected readonly withStems = linkedSignal(() => this.inCart()?.stems ?? false);

  /** Licence tier: same pattern as the stems checkbox. */
  protected readonly licence = linkedSignal<LicenceId>(() => this.inCart()?.licence ?? 'standard');
  protected readonly licences = computed(() =>
    this.licenceService.info.hasValue() ? this.licenceService.info.value().licences : [],
  );

  protected setLicence(trackId: number, licence: LicenceId): void {
    this.licence.set(licence);
    if (this.inCart()) this.cart.setLicence(trackId, licence);
  }

  protected setStems(trackId: number, stems: boolean): void {
    this.withStems.set(stems);
    if (this.inCart()) this.cart.setStems(trackId, stems);
  }
}
