import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { adminGuard } from './admin.guard';
import { adminTokenInterceptor } from './admin-token.interceptor';

describe('admin auth', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AdminAuth;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([adminTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AdminAuth);
  });

  async function logIn() {
    const done = auth.login('secret');
    backend.expectOne('/api/admin/ping').flush({ ok: true });
    expect(await done).toBe('ok');
  }

  it('does not store a token the server rejects', async () => {
    const done = auth.login('wrong');
    backend.expectOne('/api/admin/ping').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await done).toBe('invalid');
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('adds the token to admin requests only', async () => {
    await logIn();
    http.get('/api/admin/tracks').subscribe();
    http.get('/api/tracks').subscribe();
    expect(backend.expectOne('/api/admin/tracks').request.headers.get('X-Admin-Token')).toBe('secret');
    expect(backend.expectOne('/api/tracks').request.headers.has('X-Admin-Token')).toBe(false);
  });

  it('logs out and redirects on 401', async () => {
    await logIn();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.delete('/api/admin/tracks/1').subscribe({ error: () => {} });
    backend.expectOne('/api/admin/tracks/1').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/admin/login']);
  });

  it('guard redirects to login when logged out, allows when logged in', async () => {
    const run = () => TestBed.runInInjectionContext(() => adminGuard({} as never, {} as never));
    expect((run() as UrlTree).toString()).toBe('/admin/login');
    await logIn();
    expect(run()).toBe(true);
  });
});
