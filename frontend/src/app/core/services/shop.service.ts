import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Order } from '../models/order.model';
import { CartItem } from './cart.service';

/** Checkout and orders. */
@Injectable({ providedIn: 'root' })
export class ShopService {
  private readonly http = inject(HttpClient);

  /** Creates a pending order and returns the Stripe payment page to send the buyer to. */
  checkout(
    items: CartItem[],
    consent: { termsVersion: string; acceptTerms: boolean; waiveWithdrawal: boolean },
  ): Observable<{ url: string }> {
    return this.http.post<{ url: string }>('/api/checkout', {
      // ids and choices only, never prices
      items: items.map((i) => ({ trackId: i.trackId, licence: i.licence, stems: i.stems })),
      ...consent,
    });
  }

  /** An order and (once paid) its download links. Call in an injection context. */
  order(token: () => string) {
    return httpResource<Order>(() => `/api/orders/${encodeURIComponent(token())}`);
  }
}
