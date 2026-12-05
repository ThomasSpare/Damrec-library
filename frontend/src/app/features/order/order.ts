import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/services/cart.service';
import { ShopService } from '../../core/services/shop.service';

const POLL_MS = 2000;
const MAX_POLLS = 30; // ~1 minute
const LINK_REFRESH_MS = 30 * 60 * 1000; // download links expire after 1 h; refresh well before

/**
 * /order/:token — the buyer's download page (Stripe sends them here after paying).
 * The token in the URL is the secret: anyone with this link can download the files.
 */
@Component({
  selector: 'app-order',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [RouterLink],
  templateUrl: './order.html',
  styleUrl: './order.scss',
})
export class OrderPage {
  readonly token = input.required<string>();
  /** Added by Stripe to the return URL: present only right after checkout. */
  readonly session_id = input<string>();

  private readonly cart = inject(CartService);
  protected readonly order = inject(ShopService).order(this.token);
  private readonly polls = signal(0);
  protected readonly gaveUp = signal(false);

  constructor() {
    // effect() with cleanup ≈ useEffect returning a cleanup function.
    // While the payment is still being confirmed, re-check every 2 s.
    effect((onCleanup) => {
      if (!this.order.hasValue() || this.order.isLoading()) return;
      const status = this.order.value().status;

      if (status === 'pending') {
        if (this.polls() >= MAX_POLLS) {
          this.gaveUp.set(true);
          return;
        }
        const id = setTimeout(() => {
          this.polls.update((n) => n + 1);
          this.order.reload();
        }, POLL_MS);
        onCleanup(() => clearTimeout(id));
      } else {
        // Paid: keep the (expiring) download links fresh while the page stays open.
        const id = setTimeout(() => this.order.reload(), LINK_REFRESH_MS);
        onCleanup(() => clearTimeout(id));
      }
    });

    // Just came back from a successful payment → empty the cart.
    effect(() => {
      if (this.session_id() && this.order.hasValue() && this.order.value().status === 'paid') {
        this.cart.clear();
      }
    });
  }

  protected checkAgain(): void {
    this.polls.set(0);
    this.gaveUp.set(false);
    this.order.reload();
  }
}
