import { Component, computed, inject } from '@angular/core';
import { LicenceService } from '../../core/services/licence.service';
import { TermsText } from '../../shared/components/terms-text/terms-text';

/** /licence — the tiers side by side, then the full current terms. */
@Component({
  selector: 'app-licence-page',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [TermsText],
  template: `
    <h1>Licensing</h1>
    <p class="muted intro">
      One payment, no royalties, no reporting. Every version of the track is included, and you can
      use it in as many of your productions as you like.
    </p>

    <div class="tiers">
      @for (l of licences(); track l.id) {
        <section class="tier">
          <h2>{{ l.name }}</h2>
          <ul>
            @for (point of l.summary; track point) {
              <li>{{ point }}</li>
            }
          </ul>
        </section>
      }
    </div>
    <p class="muted small">
      Need TV, radio or cinema? <a href="https://damrec.se">Contact us</a> for a broadcast licence.
    </p>

    @if (terms.hasValue()) {
      <article class="terms">
        <app-terms-text [text]="terms.value().text" />
      </article>
    }
  `,
  styles: `
    :host { max-width: 860px; }
    h1 { margin: 0 0 8px; font-weight: 300; font-size: 36px; }
    .intro { max-width: 560px; }
    .muted { color: var(--muted); }
    .small { font-size: 13px; }
    a { color: var(--text); }
    .tiers { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin: 24px 0 12px; }
    .tier, .terms { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 20px; }
    .tier h2 { margin: 0 0 8px; font-size: 18px; }
    .tier ul { margin: 0; padding-left: 18px; color: var(--muted); line-height: 1.7; }
    .terms { margin-top: 32px; }
  `,
})
export class LicencePage {
  private readonly licenceService = inject(LicenceService);
  private readonly info = this.licenceService.info;

  protected readonly licences = computed(() => (this.info.hasValue() ? this.info.value().licences : []));
  protected readonly terms = this.licenceService.terms(() =>
    this.info.hasValue() ? this.info.value().termsVersion : undefined,
  );
}
