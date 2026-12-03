import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const AUDIO_TYPES = ['.wav', '.aif', '.aiff', '.flac', '.mp3'];
export const IMAGE_TYPES = ['.jpg', '.jpeg', '.png', '.webp'];

/**
 * A custom validator: a function that gets the control and returns null (valid) or an
 * errors object (invalid). The error then shows up via control.hasError('fileType').
 * Works for controls holding one File or a File[].
 */
export function fileType(allowed: string[]): ValidatorFn {
  return (control: AbstractControl<File | File[] | null>): ValidationErrors | null => {
    const value = control.value;
    const files = Array.isArray(value) ? value : value ? [value] : [];
    const bad = files.filter((f) => !allowed.some((ext) => f.name.toLowerCase().endsWith(ext)));
    return bad.length ? { fileType: { files: bad.map((f) => f.name), allowed } } : null;
  };
}
