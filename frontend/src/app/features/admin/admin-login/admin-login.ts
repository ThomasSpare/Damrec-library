import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminAuth } from '../../../core/admin/admin-auth';

@Component({
  selector: 'app-admin-login',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [ReactiveFormsModule],
  template: `
    <h1>Admin</h1>
    <!-- [formGroup] is what gives the form its (ngSubmit) event and stops the browser's
         default full-page submit. Without it, (ngSubmit) silently never fires. -->
    <form class="panel login" [formGroup]="form" (ngSubmit)="submit()">
      <label class="field">
        <span>Admin token</span>
        <input type="password" formControlName="token" autocomplete="current-password" />
      </label>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <button class="btn primary" type="submit" [disabled]="form.invalid || busy()">
        {{ busy() ? 'Checking…' : 'Log in' }}
      </button>
    </form>
  `,
  styleUrls: ['../admin.scss'],
  styles: `.login { display: flex; flex-direction: column; gap: 16px; max-width: 360px; }`,
})
export class AdminLogin {
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);

  protected readonly form = new FormGroup({
    token: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.busy.set(true);
    this.error.set(null);
    const result = await this.auth.login(this.form.controls.token.value.trim());
    this.busy.set(false);

    if (result === 'ok') this.router.navigate(['/admin']);
    else if (result === 'disabled') this.error.set('Admin is disabled: start the backend with ADMIN_TOKEN set.');
    else this.error.set('Wrong token.');
  }
}
