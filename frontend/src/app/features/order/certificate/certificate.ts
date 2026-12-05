import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LicenceService } from '../../../core/services/licence.service';
import { ShopService } from '../../../core/services/shop.service';
import { TermsText } from '../../../shared/components/terms-text/terms-text';

/**
 * /order/:token/licence/:code — a printable licence certificate for one track.
 * It shows the terms version the buyer agreed to, not necessarily today's.
 */
@Component({
  selector: 'app-certificate',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [RouterLink, DatePipe, TermsText],
  templateUrl: './certificate.html',
  styleUrl: './certificate.scss',
})
export class Certificate {
  readonly token = input.required<string>();
  readonly code = input.required<string>();

  private readonly licenceService = inject(LicenceService);
  protected readonly order = inject(ShopService).order(this.token);

  protected readonly item = computed(() =>
    this.order.hasValue() ? this.order.value().items.find((i) => i.licenceCode === this.code()) : undefined,
  );

  /** Fetched once the order has loaded and we know which version applies. */
  protected readonly terms = this.licenceService.terms(() =>
    this.order.hasValue() ? this.order.value().termsVersion : undefined,
  );

  protected readonly summary = computed(() => {
    const info = this.licenceService.info;
    const licence = this.item()?.licence;
    return info.hasValue() ? (info.value().licences.find((l) => l.id === licence)?.summary ?? []) : [];
  });

  protected readonly credit = computed(() => {
    const item = this.item();
    return item ? `Music: "${item.title}" by DAMREC – damrec.se (licence ${item.licenceCode})` : '';
  });

  protected readonly copied = signal(false);

  protected async copyCredit(): Promise<void> {
    await navigator.clipboard.writeText(this.credit());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  protected print(): void {
    window.print();
  }
}
