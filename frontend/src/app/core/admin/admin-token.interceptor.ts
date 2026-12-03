import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AdminAuth } from './admin-auth';

/**
 * An interceptor sits between every HttpClient call and the network — like axios
 * interceptors, or a wrapper around fetch(). This one:
 *   1. adds the X-Admin-Token header to /api/admin requests
 *   2. logs you out and sends you to the login page if the backend says 401
 *
 * Registered in app.config.ts with provideHttpClient(withInterceptors([...])).
 */
export const adminTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/admin')) return next(req);

  const auth = inject(AdminAuth);
  const router = inject(Router);
  const token = auth.token();

  // Requests are immutable: clone() makes a modified copy.
  const authed =
    token && !req.headers.has('X-Admin-Token')
      ? req.clone({ setHeaders: { 'X-Admin-Token': token } })
      : req;

  return next(authed).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && auth.isLoggedIn()) {
        auth.logout();
        router.navigate(['/admin/login']);
      }
      return throwError(() => err);
    }),
  );
};
