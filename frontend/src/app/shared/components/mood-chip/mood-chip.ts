import { Component, booleanAttribute, input, output } from '@angular/core';

/**
 * A mood "pill". Used two ways:
 *
 *   Display only (track card):
 *     <app-mood-chip [label]="mood" />
 *
 *   Clickable filter (catalog):
 *     <app-mood-chip [label]="mood" clickable [active]="selected() === mood" (toggled)="toggle($event)" />
 *
 * React equivalent: <MoodChip label={mood} clickable active={...} onToggle={...} />
 */
@Component({
  selector: 'app-mood-chip',
  template: `
    @if (clickable()) {
      <button
        type="button"
        class="chip clickable"
        [class.active]="active()"
        [attr.aria-pressed]="active()"
        (click)="toggled.emit(label())"
      >
        {{ label() }}
      </button>
    } @else {
      <span class="chip">{{ label() }}</span>
    }
  `,
  styleUrl: './mood-chip.scss',
})
export class MoodChip {
  /** The text on the chip. `.required` = compile error if the parent forgets it. */
  readonly label = input.required<string>();

  /**
   * booleanAttribute lets the parent write a bare `clickable` (like an HTML attribute)
   * instead of `[clickable]="true"`. Without it, a bare attribute arrives as "" (falsy).
   */
  readonly clickable = input(false, { transform: booleanAttribute });
  readonly active = input(false, { transform: booleanAttribute });

  /** Emits the label when clicked. Parent listens with (toggled)="...". */
  readonly toggled = output<string>();
}
