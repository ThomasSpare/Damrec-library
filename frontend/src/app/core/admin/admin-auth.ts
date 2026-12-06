import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IGNORE_KEY } from '../services/analytics.service';

const STORAGE_KEY = 'damrec-admin-token';

/**
 * Holds the admin token. It's kept in sessionStorage, so it survives a page reload
 * but is gone when the browser tab closes.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuth {
  private readonly http = inject(HttpClient);
  private readonly _token = signal<string | null>(sessionStorage.getItem(STORAGE_KEY));

  readonly token = this._token.asReadonly();
  readonly isLoggedIn = computed(() => this._token() !== null);

  /** Checks the token against the backend; stores it only if it's valid. */
  async login(token: string): Promise<'ok' | 'invalid' | 'disabled'> {
    try {
      // firstValueFrom turns the Observable into a Promise, so we can use await.
      await firstValueFrom(this.http.get('/api/admin/ping', { headers: { 'X-Admin-Token': token } }));
    } catch (err: unknown) {
      return (err as { status?: number }).status === 503 ? 'disabled' : 'invalid';
    }
    sessionStorage.setItem(STORAGE_KEY, token);
    localStorage.setItem(IGNORE_KEY, '1'); // your own browser never shows up in analytics
    this._token.set(token);
    return 'ok';
  }

  logout(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this._token.set(null);
  }
}
