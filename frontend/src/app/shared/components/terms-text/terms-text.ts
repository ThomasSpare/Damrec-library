import { Component, computed, input } from '@angular/core';

type Block =
  | { type: 'title' | 'h2' | 'h3' | 'p'; text: string }
  | { type: 'list'; items: string[] };

/**
 * Renders the plain-text licence terms: "## " → heading, "- " → list item, blank line → new
 * paragraph. Parsing into blocks (instead of building an HTML string for [innerHTML]) means
 * nothing in the text can ever be interpreted as HTML.
 */
@Component({
  selector: 'app-terms-text',
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.type) {
        @case ('title') { <h2 class="title">{{ block.text }}</h2> }
        @case ('h2') { <h3>{{ block.text }}</h3> }
        @case ('h3') { <h4>{{ block.text }}</h4> }
        @case ('list') {
          <ul>
            @for (item of block.items; track $index) { <li>{{ item }}</li> }
          </ul>
        }
        @default { <p>{{ block.text }}</p> }
      }
    }
  `,
  styles: `
    :host { display: block; line-height: 1.6; }
    .title { font-size: 20px; font-weight: 500; margin: 0 0 12px; }
    h3 { font-size: 16px; margin: 24px 0 6px; }
    h4 { font-size: 14px; margin: 16px 0 4px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
    p, ul { margin: 0 0 10px; }
    ul { padding-left: 20px; }
  `,
})
export class TermsText {
  readonly text = input.required<string>();

  protected readonly blocks = computed<Block[]>(() => {
    const blocks: Block[] = [];
    const lines = this.text().split(/\r?\n/);
    for (const [i, raw] of lines.entries()) {
      const line = raw.trim();
      const last = blocks.at(-1);
      if (!line) continue;
      if (i === 0) blocks.push({ type: 'title', text: line });
      else if (line.startsWith('### ')) blocks.push({ type: 'h3', text: line.slice(4) });
      else if (line.startsWith('## ')) blocks.push({ type: 'h2', text: line.slice(3) });
      else if (line.startsWith('- ')) {
        if (last?.type === 'list') last.items.push(line.slice(2));
        else blocks.push({ type: 'list', items: [line.slice(2)] });
      } else blocks.push({ type: 'p', text: line });
    }
    return blocks;
  });
}
