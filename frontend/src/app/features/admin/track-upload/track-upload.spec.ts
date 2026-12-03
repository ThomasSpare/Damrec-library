import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TrackUpload } from './track-upload';

describe('TrackUpload', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TrackUpload],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  function create() {
    const fixture = TestBed.createComponent(TrackUpload);
    fixture.detectChanges();
    backend.match('/api/moods'); // ignore the moods request
    // `form` is protected; tests may reach in through a cast.
    const form = (fixture.componentInstance as unknown as { form: TrackUpload['form'] }).form;
    return { fixture, form };
  }

  const wav = (name: string) => new File(['RIFF'], name, { type: 'audio/wav' });

  it('does not upload an incomplete form', () => {
    const { fixture } = create();
    (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    backend.expectNone('/api/admin/tracks');
  });

  it('rejects non-audio files', () => {
    const { form } = create();
    form.controls.files.controls.full.setValue(new File(['x'], 'notes.txt'));
    expect(form.controls.files.controls.full.hasError('fileType')).toBe(true);
  });

  it('sends details and files as multipart form data', () => {
    const { fixture, form } = create();
    form.patchValue({ title: 'Night Engine', bpm: 95, moods: 'Dark, Driving' });
    form.controls.files.patchValue({ full: wav('full.wav'), v30: wav('short.wav'), stems: [wav('Drums.wav'), wav('Bass.wav')] });

    (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));

    const body = backend.expectOne('/api/admin/tracks').request.body as FormData;
    expect(body.get('title')).toBe('Night Engine');
    expect(body.get('bpm')).toBe('95');
    expect((body.get('full') as File).name).toBe('full.wav');
    expect((body.get('v30') as File).name).toBe('short.wav');
    expect(body.has('v60')).toBe(false); // empty optional versions are left out
    expect(body.getAll('stems').map((f) => (f as File).name)).toEqual(['Drums.wav', 'Bass.wav']);
    expect(form.disabled).toBe(true); // locked while uploading
  });
});
