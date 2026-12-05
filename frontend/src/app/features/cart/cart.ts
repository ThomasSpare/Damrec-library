import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LicenceId } from '../../core/models/licence.model';
import { CartService, licencePrice, lineTotal } from '../../core/services/cart.service';
import { LicenceService } from '../../core/services/licence.service';
import { ShopService } from '../../core/services/shop.service';

/** /cart — review the cart, accept the terms and go to Stripe. */
@Component({
  selector: 'app-cart',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './cart.html',
  styleUrl: './cart.scss',
})
export class Cart {
  protected readonly cart = inject(CartService);
  private readonly shop = inject(ShopService);
  private readonly licenceService = inject(LicenceService);

  protected readonly lineTotal = lineTotal;
  protected readonly licencePrice = licencePrice;
  protected readonly licences = computed(() =>
    this.licenceService.info.hasValue() ? this.licenceService.info.value().licences : [],
  );

  /** Both boxes must be ticked: Validators.requiredTrue only accepts `true`. */
  protected readonly consent = new FormGroup({
    acceptTerms: new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue }),
    waiveWithdrawal: new FormControl(false, { nonNullable: true, validators: Validators.requiredTrue }),
  });

  protected readonly redirecting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected setLicence(trackId: number, licence: string): void {
    this.cart.setLicence(trackId, licence as LicenceId);
  }

  protected checkout(): void {
    const info = this.licenceService.info.hasValue() ? this.licenceService.info.value() : null;
    if (this.consent.invalid || !info) {
      this.consent.markAllAsTouched();
      return;
    }
    this.redirecting.set(true);
    this.error.set(null);
    this.shop
      .checkout(this.cart.items(), { termsVersion: info.termsVersion, ...this.consent.getRawValue() })
      .subscribe({
        // Leave the Angular app for Stripe's payment page. The cart stays in localStorage,
        // so it's still there if the buyer cancels and comes back.
        next: ({ url }) => window.location.assign(url),
        error: (err: HttpErrorResponse) => {
          this.redirecting.set(false);
          if (err.status === 409) this.licenceService.info.reload(); // terms changed: fetch the new version
          this.error.set(
            typeof err.error?.detail === 'string' ? err.error.detail : 'Checkout failed. Please try again.',
          );
        },
      });
  }
}
