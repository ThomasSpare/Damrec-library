import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

/** /orders/find — "Lost your download link?" Emails the buyer links to all their orders. */
@Component({
  selector: 'app-find-orders',
  host: { class: 'page-panel' },
  imports: [ReactiveFormsModule],
  template: `
    <h1>Find your downloads</h1>
    @if (message()) {
      <p class="done">{{ message() }}</p>
      <p class="muted small">It can take a minute to arrive. Check your spam folder too.</p>
    } @else {
      <p class="muted">Enter the email address you used at checkout and we'll send you the links to your download pages.</p>
      <form [formGroup]="form" (ngSubmit)="submit()">
        <input type="email" formControlName="email" placeholder="you@example.com" autocomplete="email" aria-label="Email" />
        <button type="submit" class="cta" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Email me my links' }}</button>
      </form>
      @if (form.controls.email.touched && form.controls.email.invalid) {
        <p class="error">Please enter a valid email address.</p>
      }
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
    }
  `,
  styles: `
    :host { max-width: 560px; }
    h1 { margin: 0 0 12px; font-weight: 300; font-size: 32px; }
    .muted { color: var(--muted); }
    .small { font-size: 13px; }
    form { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 20px; }
    input {
      flex: 1 1 240px;
      padding: 10px 12px;
      background: rgba(0, 0, 0, 0.35);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font: inherit;
      &:focus { outline: none; border-color: var(--accent); }
    }
    .cta {
      padding: 10px 18px;
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: var(--bg);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      &:disabled { opacity: 0.5; }
    }
    .done { font-size: 18px; }
    .error { color: #e0697a; font-size: 14px; }
  `,
})
export class FindOrders {
  private readonly http = inject(HttpClient);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.http
      .post<{ message: string }>('/api/orders/resend-links', { email: this.form.controls.email.value.trim() })
      .subscribe({
        next: ({ message }) => this.message.set(message),
        error: () => {
          this.busy.set(false);
          this.error.set('Something went wrong. Please try again.');
        },
      });
  }
}
