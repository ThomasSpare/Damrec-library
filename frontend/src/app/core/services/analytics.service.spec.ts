import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AnalyticsService, IGNORE_KEY } from './analytics.service';

@Component({ template: '' })
class Blank {}

describe('AnalyticsService', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'tracks/:slug', component: Blank },
          { path: 'admin', component: Blank },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(AnalyticsService).start();
  });

  afterEach(() => http.verify());

  it('marks only the first page of a visit as the entry, with its referrer', async () => {
    await router.navigateByUrl('/');
    const first = http.expectOne('/api/nav').request.body;
    expect(first).toMatchObject({ kind: 'pageview', path: '/', entry: true });
    expect(first).toHaveProperty('referrer');

    await router.navigateByUrl('/tracks/x');
    const second = http.expectOne('/api/nav').request.body;
    expect(second).toMatchObject({ path: '/tracks/x' });
    expect(second.entry).toBeUndefined();
  });

  it('skips admin pages', async () => {
    await router.navigateByUrl('/admin');
    http.expectNone('/api/nav');
  });

  it('sends nothing from an excluded browser', async () => {
    localStorage.setItem(IGNORE_KEY, '1');
    await router.navigateByUrl('/');
    http.expectNone('/api/nav');
  });
});
