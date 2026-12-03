import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminAuth } from './admin-auth';

/**
 * Route guard: runs before a route activates. Return true to allow it, or a UrlTree to
 * redirect. React Router equivalent: a loader that throws redirect('/login').
 */
export const adminGuard: CanActivateFn = () =>
  inject(AdminAuth).isLoggedIn() || inject(Router).createUrlTree(['/admin/login']);
