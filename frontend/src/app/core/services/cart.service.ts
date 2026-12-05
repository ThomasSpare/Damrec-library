import { Injectable, computed, effect, signal } from '@angular/core';
import { LicenceId } from '../models/licence.model';
import { Track } from '../models/track.model';

/** What the cart remembers about a track — just enough to show it without refetching. */
export interface CartItem {
  trackId: number;
  slug: string;
  title: string;
  cover: string;
  priceSek: number; // Standard licence
  extendedPriceSek: number; // Extended licence
  stemsPriceSek: number;
  stemCount: number;
  licence: LicenceId;
  stems: boolean; // stems add-on chosen?
}

const STORAGE_KEY = 'damrec-cart';

/**
 * The shopping cart. Signals for state, computed() for totals, and an effect() that saves
 * to localStorage on every change — so the cart survives reloads and the trip to Stripe.
 *
 * Prices shown here are only for display. The backend recalculates everything from the
 * database at checkout, so editing localStorage can't change what anyone pays.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _items = signal<CartItem[]>(loadCart());

  readonly items = this._items.asReadonly();
  readonly count = computed(() => this._items().length);
  readonly totalSek = computed(() => this._items().reduce((sum, item) => sum + lineTotal(item), 0));

  constructor() {
    // Runs once now, then again whenever _items changes.
    effect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(this._items())));
  }

  find(trackId: number): CartItem | undefined {
    return this._items().find((i) => i.trackId === trackId);
  }

  add(track: Track, licence: LicenceId, stems: boolean): void {
    if (this.find(track.id)) return; // each track is sold once; no quantities
    const item: CartItem = {
      trackId: track.id,
      slug: track.slug,
      title: track.title,
      cover: track.cover,
      priceSek: track.priceSek,
      extendedPriceSek: track.extendedPriceSek,
      stemsPriceSek: track.stemsPriceSek,
      licence,
      stemCount: track.stems.length,
      stems: stems && track.stems.length > 0,
    };
    // Signals need a NEW array to notice the change — same rule as React state.
    this._items.update((items) => [...items, item]);
  }

  setStems(trackId: number, stems: boolean): void {
    this._items.update((items) => items.map((i) => (i.trackId === trackId ? { ...i, stems } : i)));
  }

  setLicence(trackId: number, licence: LicenceId): void {
    this._items.update((items) => items.map((i) => (i.trackId === trackId ? { ...i, licence } : i)));
  }

  remove(trackId: number): void {
    this._items.update((items) => items.filter((i) => i.trackId !== trackId));
  }

  clear(): void {
    this._items.set([]);
  }
}

export function licencePrice(item: Pick<CartItem, 'licence' | 'priceSek' | 'extendedPriceSek'>): number {
  return item.licence === 'extended' ? item.extendedPriceSek : item.priceSek;
}

export function lineTotal(item: CartItem): number {
  return licencePrice(item) + (item.stems ? item.stemsPriceSek : 0);
}

function loadCart(): CartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i) => typeof i?.trackId === 'number')
      // Carts saved before licence tiers existed: default to Standard.
      .map((i) => ({ licence: 'standard', extendedPriceSek: i.priceSek * 3, ...i }));
  } catch {
    return []; // corrupted storage → start with an empty cart
  }
}
