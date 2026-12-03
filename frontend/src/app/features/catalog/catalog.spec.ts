import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Catalog } from './catalog';

describe('Catalog', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Catalog],
      // A fake HTTP backend: tests inspect requests and answer them by hand.
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function setup(params: Record<string, string>) {
    const fixture = TestBed.createComponent(Catalog);
    // In the app the router sets these from the URL; here we set them directly.
    for (const [name, value] of Object.entries(params)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/moods').flush(['Ambient', 'Dark']);
    return fixture;
  }

  it('turns URL filters into API query params', () => {
    setup({ q: 'grid', mood: 'Dark', bpmMin: '100' });

    const req = http.expectOne((r) => r.url === '/api/tracks');
    expect(req.request.params.get('q')).toBe('grid');
    expect(req.request.params.get('mood')).toBe('Dark');
    expect(req.request.params.get('bpmMin')).toBe('100');
    expect(req.request.params.has('bpmMax')).toBe(false); // default → not sent
  });

  it('writes a clicked mood to the URL', async () => {
    const fixture = setup({});
    http.expectOne((r) => r.url === '/api/tracks').flush([]);
    await fixture.whenStable(); // let the responses render

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const darkChip = [...fixture.nativeElement.querySelectorAll('app-mood-chip button')].find(
      (b: HTMLElement) => b.textContent?.trim() === 'Dark',
    ) as HTMLButtonElement;
    darkChip.click();

    expect(navigate).toHaveBeenCalledWith([], { queryParams: { mood: 'Dark' }, replaceUrl: false });
  });
});
