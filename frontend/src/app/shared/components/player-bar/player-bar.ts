import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayerService } from '../../../core/services/player.service';
import { DurationPipe } from '../../pipes/duration.pipe';

/** Sticky bottom player. It reads everything straight from PlayerService — no props needed. */
@Component({
  selector: 'app-player-bar',
  imports: [RouterLink, DurationPipe],
  template: `
    @if (player.track(); as track) {
      <div class="bar">
        <div class="cover" [style.background]="track.cover"></div>

        <div class="info">
          <a [routerLink]="['/tracks', track.slug]">{{ track.title }}</a>
          <span>{{ player.version()?.label }} version · preview</span>
        </div>
        
        
        <button type="button" class="toggle" (click)="player.toggle()">
        {{ player.isPlaying() ? '❚❚' : '▶' }}
        </button>
        
        <div class="timeline">
        <span>{{ player.currentTime() | duration }}</span>
        <div class="track" (click)="onSeek($event)">
        <div class="fill" [style.width.%]="player.progress() * 100"></div>
        </div>
        <span>{{ player.duration() | duration }}</span>
        </div>
        <div class="volume">
          <input type="range" min="0" max="1" step="0.01" [value]="player.volume()" (input)="player.setVolume(+$any($event.target).value)" />
        </div>
        </div>
        }
        `,
  styleUrl: './player-bar.scss',
})
export class PlayerBar {
  protected readonly player = inject(PlayerService);

  protected onSeek(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement;
    const { left, width } = el.getBoundingClientRect();
    this.player.seek((event.clientX - left) / width);
  }
}
