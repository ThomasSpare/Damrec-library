/**
 * Fragment shader: runs once per pixel on the GPU, every frame.
 *
 * Idea: build a "height map" of a liquid surface from layered noise that warps itself
 * (domain warping → the flowing, lava-lamp shapes), then light it like a glossy oil film:
 *   - flat areas stay near-black / deep teal
 *   - slopes get a teal sheen
 *   - the steepest curves and specular highlights get thin-film rainbow colours
 */
export const LIQUID_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec2 uRes;        // canvas size in pixels
uniform float uTime;      // seconds (already multiplied by speed)
uniform float uIntensity; // overall brightness, 0–1

// --- gradient noise ------------------------------------------------------
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(dot(hash2(i), f), dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
        dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y);
}

// Fractal noise: 3 layers of noise at increasing detail (more layers = grainier).
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

// --- the liquid surface --------------------------------------------------
float height(vec2 p) {
  float t = uTime;
  vec2 q = vec2(fbm(p + 0.05 * t), fbm(p + vec2(5.2, 1.3) - 0.04 * t));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + 0.07 * t),
                fbm(p + 2.0 * q + vec2(8.3, 2.8) - 0.06 * t));
  return fbm(p + 2.0 * r);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 p = uv * 1.1; // zoom: smaller = bigger blobs

  // Surface normal from the height map's slope (finite differences).
  float e = 2.0 / uRes.y;
  float h = height(p);
  vec2 g = vec2(height(p + vec2(e, 0.0)) - h, height(p + vec2(0.0, e)) - h) / e;
  vec3 n = normalize(vec3(-g * 0.7, 1.0)); // 0.7 = how steep the blob edges look

  // Lighting
  vec3 L = normalize(vec3(-0.5, 0.6, 0.65));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, H), 0.0), 60.0);
  float rim = 1.0 - n.z;                    // 0 = flat, → 1 = steep
  float slope = smoothstep(0.1, 0.6, rim);

  // Thin-film (soap bubble / oil) colours: hue shifts with height and slope.
  float film = h * 3.0 + rim * 2.5 + uTime * 0.01;
  vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (film + vec3(0.0, 0.33, 0.67)));
  vec3 irid = mix(vec3(0.25, 0.85, 0.9), rainbow, 0.55); // mostly cyan, partly rainbow

  vec3 base = mix(vec3(0.005, 0.008, 0.012), vec3(0.01, 0.06, 0.07), smoothstep(-0.2, 0.5, h));
  float lines = smoothstep(0.85, 1.0, abs(sin(h * 45.0))); // faint contour rings

  vec3 col = base;
  col += vec3(0.0, 0.25, 0.3) * slope * 0.25;               // teal sheen
  col += irid * (spec * 1.4 + pow(slope, 3.0) * 0.7);      // rainbow highlights
  col += vec3(0.1, 0.35, 0.4) * lines * slope * 0.12;

  col *= 1.0 - 0.35 * dot(uv, uv); // vignette
  col *= uIntensity;
  gl_FragColor = vec4(col, 1.0);
}
`;
