import { Routes } from '@angular/router';
import { adminGuard } from '../../core/admin/admin.guard';
import { AdminLogin } from './admin-login/admin-login';
import { AdminTracks } from './admin-tracks/admin-tracks';
import { AnalyticsPage } from './analytics/analytics-page';
import { TrackUpload } from './track-upload/track-upload';

/** Child routes of /admin (lazy-loaded from app.routes.ts). */
export const ADMIN_ROUTES: Routes = [
  { path: 'login', title: 'Admin login · DAMREC', component: AdminLogin },
  {
    path: '',
    canActivate: [adminGuard], // protects every child route below
    children: [
      { path: '', title: 'Admin · DAMREC', component: AdminTracks },
      { path: 'new', title: 'Upload track · DAMREC', component: TrackUpload },
      { path: 'analytics', title: 'Analytics · DAMREC', component: AnalyticsPage },
    ],
  },
];
