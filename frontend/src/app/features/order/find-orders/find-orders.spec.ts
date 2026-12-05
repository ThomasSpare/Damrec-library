import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FindOrders } from './find-orders';

describe('FindOrders', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [FindOrders],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FindOrders);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const type = (value: string) => {
      const input = el.querySelector('input')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () => el.querySelector('form')!.dispatchEvent(new Event('submit'));
    return { fixture, el, type, submit, http: TestBed.inject(HttpTestingController) };
  }

  it('does not send an invalid address', () => {
    const { type, submit, http } = setup();
    type('not-an-email');
    submit();
    http.expectNone('/api/orders/resend-links');
  });

  it('sends the address and shows the server message', async () => {
    const { fixture, el, type, submit, http } = setup();
    type('  buyer@example.com ');
    submit();
    const req = http.expectOne('/api/orders/resend-links');
    expect(req.request.body).toEqual({ email: 'buyer@example.com' });
    req.flush({ message: "If there are orders for that address, we've emailed the download links." });
    await fixture.whenStable();
    expect(el.textContent).toContain("we've emailed the download links");
  });
});
