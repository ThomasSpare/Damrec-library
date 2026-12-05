import { httpResource } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { LicenceInfo } from '../models/licence.model';

@Injectable({ providedIn: 'root' })
export class LicenceService {
  /** Tiers + the current terms version. Loaded once, shared app-wide. */
  readonly info = httpResource<LicenceInfo>(() => '/api/licences');

  /** Full terms text of a given version (orders keep the version the buyer agreed to). */
  terms(version: () => string | undefined) {
    return httpResource<{ version: string; text: string }>(() => {
      const v = version();
      // Returning undefined means "don't fetch yet" — e.g. until the order has loaded.
      return v ? `/api/licences/terms/${encodeURIComponent(v)}` : undefined;
    });
  }
}
