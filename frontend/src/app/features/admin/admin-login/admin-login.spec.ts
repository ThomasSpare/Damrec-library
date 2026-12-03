import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminLogin } from './admin-login';

describe('AdminLogin', () => {
  it('submitting the form sends the token to the backend', () => {
    TestBed.configureTestingModule({
      imports: [AdminLogin],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AdminLogin);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const input = el.querySelector('input')!;
    input.value = 'secret';
    input.dispatchEvent(new Event('input'));

    const submit = new Event('submit', { cancelable: true });
    el.querySelector('form')!.dispatchEvent(submit);

    expect(submit.defaultPrevented).toBe(true); // the browser must NOT do a full-page form submit
    const req = TestBed.inject(HttpTestingController).expectOne('/api/admin/ping');
    expect(req.request.headers.get('X-Admin-Token')).toBe('secret');
  });
});
