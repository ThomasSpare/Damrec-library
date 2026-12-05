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
  {
    path: 'cart',
    title: 'Cart · DAMREC',
    loadComponent: () => import('./features/cart/cart').then((m) => m.Cart),
  },
  {
    path: 'licence',
    title: 'Licensing · DAMREC',
    loadComponent: () => import('./features/licence/licence-page').then((m) => m.LicencePage),
  },
  {
    path: 'orders/find',
    title: 'Find your downloads · DAMREC',
    loadComponent: () =>
      import('./features/order/find-orders/find-orders').then((m) => m.FindOrders),
  },
  {
    path: 'order/:token/licence/:code',
    title: 'Licence certificate · DAMREC',
    loadComponent: () =>
      import('./features/order/certificate/certificate').then((m) => m.Certificate),
  },
  {
    path: 'order/:token',
    title: 'Your order · DAMREC',
    loadComponent: () => import('./features/order/order').then((m) => m.OrderPage),
  },
  {
    // Everything under /admin is in its own lazy-loaded bundle: visitors never download it.
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
