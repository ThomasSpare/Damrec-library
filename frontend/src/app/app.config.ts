import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { adminTokenInterceptor } from './core/admin/admin-token.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding: route params (:slug) and query params are passed to components as input()s
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      // XHR instead of the default fetch(): fetch can't report upload progress.
      // (If you add SSR later, use withXhr() only in the browser config.)
      withXhr(),
      withInterceptors([adminTokenInterceptor]),
    ),
  ],
};
