import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/admin/admin-api';
import { TrackService } from '../../../core/services/track.service';
import { FileSizePipe } from './file-size.pipe';
import { AUDIO_TYPES, IMAGE_TYPES, fileType } from './file-validators';

/** The five lengths a track can be sold in. `field` = the form/API field name. */
const VERSION_SLOTS = [
  { field: 'full', label: 'Full length', required: true },
  { field: 'v60', label: '60 seconds', required: false },
  { field: 'v30', label: '30 seconds', required: false },
  { field: 'v15', label: '15 seconds', required: false },
  { field: 'loop', label: 'Loop', required: false },
] as const;
type VersionField = (typeof VERSION_SLOTS)[number]['field'];

const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].flatMap((n) => [
  `${n} minor`,
  `${n} major`,
]);

/**
 * /admin/new — upload a track.
 *
 * Reactive Forms: the form's structure, values and validation live in TypeScript
 * (like react-hook-form), and the template just binds to it with formControlName.
 * The form is fully typed: form.getRawValue().bpm is a number, files.full is File | null.
 */
@Component({
  selector: 'app-track-upload',
  // Adds a class to this component's own element (<app-…>), like a className on the root.
  host: { class: 'page-panel' },
  imports: [ReactiveFormsModule, RouterLink, FileSizePipe],
  templateUrl: './track-upload.html',
  styleUrls: ['../admin.scss', './track-upload.scss'],
})
export class TrackUpload {
  private readonly fb = inject(NonNullableFormBuilder); // "non-nullable": reset() goes back to initial values, not null
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly trackService = inject(TrackService);

  protected readonly versionSlots = VERSION_SLOTS;
  protected readonly keys = KEYS;
  protected readonly existingMoods = this.trackService.moods;

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    bpm: [90, [Validators.required, Validators.min(20), Validators.max(300)]],
    key: ['A minor', Validators.required],
    moods: [''],
    description: ['', Validators.maxLength(2000)],
    priceSek: [490, [Validators.required, Validators.min(0)]],
    extendedPriceSek: [1470, [Validators.required, Validators.min(0)]],
    stemsPriceSek: [290, [Validators.required, Validators.min(0)]],
    // A nested group. Files aren't supported by <input> + formControlName out of the box,
    // so these controls are set by hand in onFiles().
    files: this.fb.group({
      full: this.fb.control<File | null>(null, [Validators.required, fileType(AUDIO_TYPES)]),
      v60: this.fb.control<File | null>(null, fileType(AUDIO_TYPES)),
      v30: this.fb.control<File | null>(null, fileType(AUDIO_TYPES)),
      v15: this.fb.control<File | null>(null, fileType(AUDIO_TYPES)),
      loop: this.fb.control<File | null>(null, fileType(AUDIO_TYPES)),
      stems: this.fb.control<File[]>([], fileType(AUDIO_TYPES)),
      cover: this.fb.control<File | null>(null, fileType(IMAGE_TYPES)),
    }),
  });
  protected readonly files = this.form.controls.files.controls;

  protected readonly progress = signal<number | null>(null); // 0–1 while uploading
  protected readonly serverError = signal<string | null>(null);

  /** Called by the file inputs' (change) event. */
  protected onFiles(field: VersionField | 'stems' | 'cover', event: Event): void {
    const picked = Array.from((event.target as HTMLInputElement).files ?? []);
    if (field === 'stems') {
      this.files.stems.setValue(picked);
      this.files.stems.markAsTouched();
    } else {
      this.files[field].setValue(picked[0] ?? null);
      this.files[field].markAsTouched();
    }
  }

  /** Clicking a suggested mood adds it to the comma-separated list. */
  protected addMood(mood: string): void {
    const control = this.form.controls.moods;
    const current = control.value.split(',').map((m) => m.trim()).filter(Boolean);
    if (!current.some((m) => m.toLowerCase() === mood.toLowerCase())) {
      control.setValue([...current, mood].join(', '));
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // reveal every validation message at once
      return;
    }
    const value = this.form.getRawValue();

    // Files can't go in JSON, so the request is multipart/form-data.
    const data = new FormData();
    data.append('title', value.title.trim());
    data.append('bpm', String(value.bpm));
    data.append('key', value.key);
    data.append('moods', value.moods);
    data.append('description', value.description);
    data.append('priceSek', String(value.priceSek));
    data.append('extendedPriceSek', String(value.extendedPriceSek));
    data.append('stemsPriceSek', String(value.stemsPriceSek));
    for (const slot of VERSION_SLOTS) {
      const file = value.files[slot.field];
      if (file) data.append(slot.field, file);
    }
    for (const stem of value.files.stems) data.append('stems', stem);
    if (value.files.cover) data.append('cover', value.files.cover);

    this.serverError.set(null);
    this.progress.set(0);
    this.form.disable(); // lock the form while uploading

    this.api
      .createTrack(data)
      // Leaving the page cancels the upload (the subscription ends → the request is aborted).
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress) {
            this.progress.set(event.total ? event.loaded / event.total : 0);
          } else if (event.type === HttpEventType.Response && event.body) {
            this.trackService.reloadMoods();
            this.router.navigate(['/tracks', event.body.slug]);
          }
        },
        error: (err: HttpErrorResponse) => {
          this.progress.set(null);
          this.form.enable();
          this.serverError.set(describeError(err));
        },
      });
  }
}

/** FastAPI errors: { detail: "message" } or { detail: [{ loc, msg }, …] } for validation. */
function describeError(err: HttpErrorResponse): string {
  const detail = err.error?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => `${d.loc?.at(-1) ?? 'field'}: ${d.msg}`).join(' · ');
  }
  if (err.status === 0) return 'Could not reach the server. Is the backend running?';
  if (err.status === 413) return 'The files are too large for the server.';
  return `Upload failed (${err.status}).`;
}
