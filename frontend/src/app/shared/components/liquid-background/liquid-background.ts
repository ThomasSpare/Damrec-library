import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { LiquidRenderer, createLiquidRenderer } from './liquid-renderer';

/**
 * Animated liquid background, fixed behind the whole app.
 *
 *   <app-liquid-background [intensity]="0.8" [speed]="1" />
 *
 * Shows how Angular hosts non-Angular code (here: raw WebGL):
 *   viewChild()       ≈ useRef() on an element
 *   afterNextRender() ≈ useEffect(..., []) — runs once, after the DOM exists, browser only
 *   DestroyRef        ≈ the cleanup function returned from useEffect
 *   effect()          ≈ useEffect([intensity]) — pushes input changes into the renderer
 */
@Component({
  selector: 'app-liquid-background',
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: -1; /* behind all page content */
      pointer-events: none;
      background: var(--bg); /* shown if WebGL is unavailable */
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class LiquidBackground {
  /** Overall brightness, 0–1. Lower it if text gets hard to read. */
  readonly intensity = input(0.85);
  /** Animation speed multiplier. 0 = frozen. */
  readonly speed = input(1);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly renderer = signal<LiquidRenderer | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      // Respect the OS "reduce motion" setting: draw one still frame instead of animating.
      const animate = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const renderer = createLiquidRenderer(this.canvas().nativeElement, { animate });
      this.renderer.set(renderer);
      destroyRef.onDestroy(() => renderer?.destroy());
    });

    // Re-runs whenever renderer(), intensity() or speed() changes.
    effect(() => {
      const renderer = this.renderer();
      renderer?.setIntensity(this.intensity());
      renderer?.setSpeed(this.speed());
    });
  }
}
