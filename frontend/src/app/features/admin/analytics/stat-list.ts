import { Component, computed, input } from '@angular/core';

export interface StatRow {
  label: string;
  sub?: string | null; // smaller text after the label
  count: number;
  extra?: string | null; // e.g. "3 listeners · 1 full"
}

/**
 * A titled list with a bar behind each row, sized relative to the biggest count.
 * Purely presentational: data in through input()s, nothing out (React: a props-only component).
 */
@Component({
  selector: 'app-stat-list',
  template: `
    <h3>
      {{ title() }}
      <span>{{ unit() }}</span>
    </h3>
    <ol>
      @for (row of rows(); track $index) {
        <li>
          <span class="bar" [style.width.%]="(row.count / max()) * 100"></span>
          <span class="label" [title]="row.label">
            {{ row.label }}
            @if (row.sub) {
              <small>{{ row.sub }}</small>
            }
          </span>
          @if (row.extra) {
            <span class="extra">{{ row.extra }}</span>
          }
          <span class="count">{{ row.count }}</span>
        </li>
      } @empty {
        <li class="empty">No data yet</li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
      min-width: 0;
    }
    h3 {
      display: flex;
      justify-content: space-between;
      margin: 0 0 10px;
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--muted);
      span { letter-spacing: 0.05em; text-transform: none; }
    }
    ol { list-style: none; margin: 0; padding: 0; max-height: 330px; overflow-y: auto; }
    li {
      position: relative;
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 5px 8px;
      font-size: 14px;
    }
    .bar {
      position: absolute;
      inset: 2px auto 2px 0;
      background: color-mix(in srgb, var(--accent) 18%, transparent);
      border-radius: 4px;
      z-index: -1;
    }
    li { isolation: isolate; }
    .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { color: var(--muted); margin-left: 4px; }
    .extra { color: var(--muted); font-size: 12px; white-space: nowrap; }
    .count { font-variant-numeric: tabular-nums; font-weight: 600; }
    .empty { color: var(--muted); }
  `,
})
export class StatList {
  readonly title = input.required<string>();
  readonly rows = input.required<StatRow[]>();
  readonly unit = input('');

  protected readonly max = computed(() => Math.max(1, ...this.rows().map((r) => r.count)));
}
