import { LIQUID_FRAGMENT_SHADER } from './liquid.frag';

/**
 * Plain WebGL — no Angular in this file. Draws the liquid shader full-screen.
 *
 * Performance: the shader is heavy, so it renders at a fraction of the screen resolution
 * (the CSS stretches it; the blur is invisible on soft liquid shapes) and at max 30 fps.
 * requestAnimationFrame also pauses automatically when the tab is hidden.
 */
export interface LiquidRenderer {
  setIntensity(value: number): void;
  setSpeed(value: number): void;
  destroy(): void;
}

const VERTEX_SHADER = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const RESOLUTION_SCALE = 0.5;
const FRAME_INTERVAL_MS = 1000 / 30;

/** Returns null if WebGL isn't available — the page then keeps its plain dark background. */
export function createLiquidRenderer(
  canvas: HTMLCanvasElement,
  options: { animate: boolean },
): LiquidRenderer | null {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;

  const program = buildProgram(gl);
  if (!program) return null;
  gl.useProgram(program);

  // One triangle that covers the whole screen.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, 'uRes');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const uIntensity = gl.getUniformLocation(program, 'uIntensity');

  let intensity = 1;
  let speed = 1;
  let time = 20; // start mid-flow rather than at the noise origin
  let lastFrame = 0;
  let frameId = 0;

  const draw = () => {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, time);
    gl.uniform1f(uIntensity, intensity);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * RESOLUTION_SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * RESOLUTION_SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      draw();
    }
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  draw();

  const loop = (now: number) => {
    frameId = requestAnimationFrame(loop);
    if (now - lastFrame < FRAME_INTERVAL_MS) return;
    // Advance time by the real elapsed time (capped, so returning to the tab doesn't jump).
    const dt = lastFrame ? Math.min(now - lastFrame, 100) / 1000 : 0;
    lastFrame = now;
    time += dt * speed;
    draw();
  };
  if (options.animate) frameId = requestAnimationFrame(loop);

  return {
    setIntensity(value) {
      intensity = value;
      if (!options.animate) draw();
    },
    setSpeed(value) {
      speed = value;
    },
    destroy() {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

function buildProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Liquid shader failed to compile:', gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, LIQUID_FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Liquid shader failed to link:', gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}
