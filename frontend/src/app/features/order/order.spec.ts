import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Order } from '../../core/models/order.model';
import { CartService } from '../../core/services/cart.service';
import { OrderPage } from './order';

const order = (status: Order['status']): Order => ({
  token: 'abc',
  status,
  email: 'buyer@example.com',
  customerName: 'Buyer',
  totalSek: 600,
  termsVersion: '1',
  paidAt: status === 'paid' ? '2026-12-05T12:00:00Z' : null,
  items: [
    {
      title: 'Night Engine',
      slug: 'night-engine',
      cover: '',
      licence: 'standard',
      licenceName: 'Standard',
      licenceCode: 'DMR-TEST1234',
      includeStems: true,
      priceSek: 600,
      downloads:
        status === 'paid'
          ? [
              { label: 'Full', kind: 'version', url: '/api/downloads/abc/version/1?exp=1&sig=x' },
              { label: 'Everything (zip)', kind: 'zip', url: '/api/downloads/abc/zip/1?exp=1&sig=y' },
            ]
          : [],
    },
  ],
});

describe('OrderPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [OrderPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => vi.useRealTimers());

  function open(params: Record<string, string>) {
    const fixture = TestBed.createComponent(OrderPage);
    for (const [k, v] of Object.entries(params)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    TestBed.tick();
    return fixture;
  }

  /** whenStable() would wait for the faked timers, so flush promises + render by hand. */
  async function settle(fixture: ReturnType<typeof open>) {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    fixture.detectChanges();
  }

  it('keeps checking while the payment is pending, then shows downloads', async () => {
    const fixture = open({ token: 'abc' });
    http.expectOne('/api/orders/abc').flush(order('pending'));
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Confirming your payment');

    await vi.advanceTimersByTimeAsync(2000); // poll interval
    TestBed.tick();
    http.expectOne('/api/orders/abc').flush(order('paid'));
    await settle(fixture);

    const links = [...fixture.nativeElement.querySelectorAll('a.dl')] as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/api/downloads/abc/version/1?exp=1&sig=x',
      '/api/downloads/abc/zip/1?exp=1&sig=y',
    ]);
  });

  it('empties the cart after returning from a successful payment', async () => {
    const cart = TestBed.inject(CartService);
    cart.add({ id: 1, slug: 's', title: 'T', cover: '', priceSek: 1, stemsPriceSek: 0, stems: [] } as never, 'standard', false);

    const fixture = open({ token: 'abc', session_id: 'cs_test_123' });
    http.expectOne('/api/orders/abc').flush(order('paid'));
    await settle(fixture);
    expect(cart.count()).toBe(0);
  });

  it('does not empty the cart when just revisiting the page', async () => {
    const cart = TestBed.inject(CartService);
    cart.add({ id: 1, slug: 's', title: 'T', cover: '', priceSek: 1, stemsPriceSek: 0, stems: [] } as never, 'standard', false);

    const fixture = open({ token: 'abc' });
    http.expectOne('/api/orders/abc').flush(order('paid'));
    await settle(fixture);
    expect(cart.count()).toBe(1);
  });
});
