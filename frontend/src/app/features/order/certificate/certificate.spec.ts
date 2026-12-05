import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Certificate } from './certificate';

describe('Certificate', () => {
  it('shows the licence and the terms version the buyer agreed to', async () => {
    TestBed.configureTestingModule({
      imports: [Certificate],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Certificate);
    fixture.componentRef.setInput('token', 'abc');
    fixture.componentRef.setInput('code', 'DMR-AAAA2222');
    fixture.detectChanges();
    TestBed.tick();

    http.expectOne('/api/orders/abc').flush({
      token: 'abc', status: 'paid', email: 'a@b.se', customerName: 'Ada Buyer', totalSek: 1470,
      termsVersion: '1', paidAt: '2026-12-05T12:00:00Z',
      items: [{ title: 'Night Engine', slug: 'n', cover: '', licence: 'extended', licenceName: 'Extended',
        licenceCode: 'DMR-AAAA2222', includeStems: false, priceSek: 1470, downloads: [] }],
    });
    // whenStable() waits for open requests, so answer the tier list too (current terms: v2).
    http.expectOne('/api/licences').flush({ termsVersion: '2', licences: [] });
    await new Promise((resolve) => setTimeout(resolve)); // let the order response be processed
    TestBed.tick(); // …so the terms request (which depends on it) is sent
    // Terms are fetched for the order's version (1), not "whatever is current".
    http.expectOne('/api/licences/terms/1').flush({ version: '1', text: 'Terms v1\n## 1. Scope' });
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('DMR-AAAA2222');
    expect(text).toContain('Ada Buyer');
    expect(text).toContain('Extended');
    expect(text).toContain('Version 1');
    expect(text).toContain('Music: "Night Engine" by DAMREC');
  });
});
