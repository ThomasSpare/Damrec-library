import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Library · DAMREC',
    loadComponent: () => import('./features/catalog/catalog').then((m) => m.Catalog),
  },
  {
    // Lazy-loaded: this page's code is only downloaded when someone opens a track.
    path: 'tracks/:slug',
    title: 'Track · DAMREC',
    loadComponent: () =>
      import('./features/track-detail/track-detail').then((m) => m.TrackDetail),
  },
  { path: '**', redirectTo: '' },
];
