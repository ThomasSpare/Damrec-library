import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Track } from '../models/track.model';

/**
 * Admin write operations. These use HttpClient (Observables) instead of httpResource,
 * because httpResource is for *reading* data; uploads and deletes are actions you trigger.
 * (React: useQuery vs useMutation.)
 */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  /**
   * Upload a new track. `observe: 'events'` + `reportProgress` make the Observable emit
   * progress events while uploading, then the final response.
   */
  createTrack(data: FormData): Observable<HttpEvent<Track>> {
    return this.http.post<Track>('/api/admin/tracks', data, {
      observe: 'events',
      reportProgress: true,
    });
  }

  deleteTrack(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/tracks/${id}`);
  }
}
