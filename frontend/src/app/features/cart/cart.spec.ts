import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Track } from '../../core/models/track.model';
import { CartService } from '../../core/services/cart.service';
import { Cart } from './cart';

const track = (id: number, stems = 2): Track => ({
  id,
  slug: `t${id}`,
  title: `Track ${id}`,
  bpm: 90,
  key: 'A minor',
  moods: [],
  description: '',
  cover: '',
  priceSek: 400,
  extendedPriceSek: 1200,
  stemsPriceSek: 200,
  versions: [],
  stems: Array.from({ length: stems }, (_, i) => ({ id: i, name: `S${i}` })),
  purchasable: true,
});

describe('CartService', () => {
  beforeEach(() => localStorage.clear());

  it('adds each track once and totals the price', () => {
    const cart = TestBed.inject(CartService);
    cart.add(track(1), 'standard', true);
    cart.add(track(1), 'standard', false); // duplicate ignored
    cart.add(track(2), 'extended', false);
    expect(cart.count()).toBe(2);
    expect(cart.totalSek()).toBe(400 + 200 + 1200);

    cart.setStems(1, false);
    cart.setLicence(2, 'standard');
    expect(cart.totalSek()).toBe(800);
  });

  it('ignores stems for a track that has none', () => {
    const cart = TestBed.inject(CartService);
    cart.add(track(3, 0), 'standard', true);
    expect(cart.items()[0].stems).toBe(false);
  });

  it('saves to localStorage and loads it back', () => {
    TestBed.inject(CartService).add(track(1), 'standard', true);
    TestBed.tick(); // let the saving effect run
    TestBed.resetTestingModule();
    expect(TestBed.inject(CartService).items().map((i) => i.trackId)).toEqual([1]);
  });

  it('upgrades carts saved before licence tiers existed', () => {
    localStorage.setItem('damrec-cart', JSON.stringify([{ trackId: 1, priceSek: 400, stemsPriceSek: 0, stems: false }]));
    const item = TestBed.inject(CartService).items()[0];
    expect(item.licence).toBe('standard');
  });

  it('survives corrupted storage', () => {
    localStorage.setItem('damrec-cart', '{not json');
    expect(TestBed.inject(CartService).count()).toBe(0);
  });
});

describe('Cart page', () => {
  beforeEach(() => localStorage.clear());

  async function openCart() {
    TestBed.configureTestingModule({
      imports: [Cart],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const cart = TestBed.inject(CartService);
    cart.add(track(1), 'standard', true);
    cart.add(track(2), 'extended', false);

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Cart);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/licences').flush({
      termsVersion: '1',
      licences: [
        { id: 'standard', name: 'Standard', summary: [] },
        { id: 'extended', name: 'Extended', summary: [] },
      ],
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const submit = () => el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const tick = (n: number) => {
      const box = el.querySelectorAll<HTMLInputElement>('.consent input')[n];
      box.click(); // click() toggles the checkbox and fires the events the form listens to
    };
    return { fixture, http, el, submit, tick };
  }

  it('blocks checkout until both consent boxes are ticked', async () => {
    const { fixture, http, el, submit, tick } = await openCart();
    submit();
    tick(0); // only the terms
    submit();
    fixture.detectChanges();
    http.expectNone('/api/checkout');
    expect(el.textContent).toContain('Please tick both boxes');
  });

  it('sends ids, licence and stems choices plus consent, never prices', async () => {
    const { http, submit, tick } = await openCart();
    tick(0);
    tick(1);
    submit();

    expect(http.expectOne('/api/checkout').request.body).toEqual({
      items: [
        { trackId: 1, licence: 'standard', stems: true },
        { trackId: 2, licence: 'extended', stems: false },
      ],
      termsVersion: '1',
      acceptTerms: true,
      waiveWithdrawal: true,
    });
  });
});
