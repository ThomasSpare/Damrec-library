import { Injectable, computed, inject, signal } from '@angular/core';
import { Track, TrackVersion } from '../models/track.model';
import { AnalyticsService } from './analytics.service';


/**
 * Global audio player. Because it's a root singleton, the same <audio> keeps
 * playing while the user navigates between pages.
 *
 * React mental model: this is a store (like Zustand) + the logic that would
 * otherwise live in a useAudio() hook — but any component can `inject()` it.
 */
@Injectable({ providedIn: 'root' })
export class PlayerService {
  private readonly audio = new Audio();
  private readonly analytics = inject(AnalyticsService);

  // --- state (signals ≈ useState, but fine-grained and usable anywhere) ---
  readonly track = signal<Track | null>(null);
  readonly version = signal<TrackVersion | null>(null);
  readonly isPlaying = signal(false);
  readonly currentTime = signal(0);
  readonly duration = signal(0);


  private readonly _volume = signal(1); // 0–1, default to max
  readonly volume = this._volume.asReadonly();



  // --- derived state (computed ≈ useMemo, with automatic dependency tracking) ---
  readonly progress = computed(() =>
    this.duration() ? this.currentTime() / this.duration() : 0,
  );

  constructor() {
    this.audio.preload = 'metadata';
    this.audio.addEventListener('timeupdate', () => this.currentTime.set(this.audio.currentTime));
    this.audio.addEventListener('loadedmetadata', () => this.duration.set(this.audio.duration));
    this.audio.addEventListener('play', () => this.isPlaying.set(true));
    this.audio.addEventListener('pause', () => this.isPlaying.set(false));
    this.audio.addEventListener('ended', () => {
      this.isPlaying.set(false);
      const track = this.track(), version = this.version();
      if (track && version) this.analytics.complete(track, version); // listened to the end
    });
    this.audio.addEventListener('volumechange', () => this._volume.set(this.audio.volume));
  }

  /** Is this track (optionally this exact version) the one currently playing? */
  isActive(track: Track, version?: TrackVersion): boolean {
    return (
      this.isPlaying() &&
      this.track()?.id === track.id &&
      (!version || this.version()?.id === version.id)
    );
  }

setVolume(volume: number): void {
    this.audio.volume = volume;
  }

  /** Play a track (defaults to its full version). Toggles pause if it's already playing. */
  play(track: Track, version: TrackVersion = track.versions[0]): void {
    if (this.version()?.id === version.id) {
      this.toggle();
      return;
    }
    this.track.set(track);
    this.version.set(version);
    this.currentTime.set(0);
    this.audio.src = version.previewUrl;
    void this.audio.play();
    this.analytics.play(track, version); // counted when a version starts, not on pause/resume
  }

  toggle(): void {
    if (!this.version()) return;
    this.audio.paused ? void this.audio.play() : this.audio.pause();
  }

  /** Seek to a position, 0–1. */
  seek(fraction: number): void {
    if (this.duration()) this.audio.currentTime = fraction * this.duration();
  }
}
