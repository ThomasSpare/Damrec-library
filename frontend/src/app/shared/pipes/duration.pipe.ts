import { Pipe, PipeTransform } from '@angular/core';

/** 214 → "3:34". Usage in templates: {{ seconds | duration }} */
@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  transform(totalSeconds: number | null | undefined): string {
    const s = Math.max(0, Math.floor(totalSeconds ?? 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
