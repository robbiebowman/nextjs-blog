import { useEffect, useRef } from 'react'
import { drawSanta, NOSE, SANTA_FRAMES, SANTA_W } from './santa-sprite'

/*
 * Flying through a vast field of daytime cumulus.
 *
 * A real 3D scene: a layer of cumulus between y = CLOUD_BASE and y = CLOUD_TOP,
 * ray-marched through baked 3D noise, with a sea of cloud along its floor, open
 * blue sky above and a thin layer of high, wispy cloud higher still. The camera
 * flies forward through the middle of the layer along a gently winding path,
 * yawing and banking into its turns; a corridor along that path is kept clear,
 * so towers slide past on either side without the camera ever flying into one.
 *
 * The noise is the Perlin-Worley kind used for film and game skies: a billowy
 * shape texture whose edges are eaten into by a finer Worley texture, which is
 * what gives cumulus their crisp cauliflower outline. Both are baked on the GPU
 * at load. Each frame jitters where the march starts and blends with the last,
 * so the march noise averages away instead of showing as grain.
 */

const SHAPE_SIZE = 128
const DETAIL_SIZE = 64
const CLOUD_BASE = 0.0
const CLOUD_TOP = 75.0
const CAM_HEIGHT = 30.0
const CIRRUS_HEIGHT = 160.0
const FLY_SPEED = 3.0 // world units per second
const NOISE_OFFSET = [0, 0, 0]
const SUN_DIR = [-0.7, 0.55, 0.3] // high, to the left and a little behind: lit faces, shadowed flanks
// At night the moon hangs low ahead and to the right, so the clouds are lit
// from behind and their edges catch the light (and it is in view)
const MOON_DIR = [0.34, 0.2, -1.0]
const NIGHT_EASE = 1.1 // seconds to fade between day and night

// In December, a few seconds in, Santa and his reindeer fly across the sky in
// the distance: rising out of the cloud tops, arcing over and sinking back in
// behind them.
const SANTA_DELAY = 4.5 // seconds after load
const SANTA_DIST = 170 // world units from the camera
const SANTA_SIZE = [42, 10.5] // world units: the sprite's width and height
const SANTA_RATE = 0.065 // radians of sky crossed per second
const SANTA_ARC = [-0.045, 0.1] // elevation (radians) at the ends of his flight, and at its top
const SANTA_FADE = 0.14 // fraction of the flight he takes to fade in, and out
const santaSeason = () => new Date().getMonth() === 11

// The flight path wanders sideways as it goes; the shader keeps a corridor
// along it clear. Same formula in both places.
const PATH = [22, 0.011, 9, 0.029] // amplitude, frequency, amplitude, frequency
const pathX = (z) => PATH[0] * Math.sin(z * PATH[1]) + PATH[2] * Math.sin(z * PATH[3])
const pathSlope = (z) => PATH[0] * PATH[1] * Math.cos(z * PATH[1]) + PATH[2] * PATH[3] * Math.cos(z * PATH[3])

const VERT = `#version 300 es
layout(location = 0) in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`

// Tileable Perlin and Worley noise, one slice of a 3D texture per draw
const BAKE = `#version 300 es
precision highp float;
uniform float uZ;
uniform float uSize;
uniform int uMode; // 0: shape, 1: detail
out vec4 o;

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// 1 at the feature points, falling to 0 between them
float worley(vec3 p, float freq) {
  vec3 x = p * freq;
  vec3 id = floor(x);
  vec3 f = fract(x);
  float md = 1.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec3 o = vec3(i, j, k);
    vec3 h = hash33(mod(id + o, freq) + freq * 7.31);
    vec3 d = o + h - f;
    md = min(md, dot(d, d));
  }
  return 1.0 - sqrt(md);
}

float worleyFbm(vec3 p, float freq) {
  return worley(p, freq) * 0.625 + worley(p, freq * 2.0) * 0.25 + worley(p, freq * 4.0) * 0.125;
}

float grad(vec3 i, vec3 f, vec3 o, float freq, float seed) {
  vec3 g = normalize(hash33(mod(i + o, freq) + seed) * 2.0 - 1.0);
  return dot(g, f - o);
}

float perlin(vec3 p, float freq, float seed) {
  vec3 x = p * freq;
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(grad(i, f, vec3(0, 0, 0), freq, seed), grad(i, f, vec3(1, 0, 0), freq, seed), u.x),
        mix(grad(i, f, vec3(0, 1, 0), freq, seed), grad(i, f, vec3(1, 1, 0), freq, seed), u.x), u.y),
    mix(mix(grad(i, f, vec3(0, 0, 1), freq, seed), grad(i, f, vec3(1, 0, 1), freq, seed), u.x),
        mix(grad(i, f, vec3(0, 1, 1), freq, seed), grad(i, f, vec3(1, 1, 1), freq, seed), u.x), u.y),
    u.z);
}

float perlinFbm(vec3 p, float freq) {
  float s = 0.0, a = 1.0, n = 0.0;
  for (int k = 0; k < 5; k++) {
    s += perlin(p, freq, float(k) * 17.31) * a;
    n += a;
    a *= 0.5;
    freq *= 2.0;
  }
  return clamp(s / n * 1.1 + 0.5, 0.0, 1.0);
}

void main() {
  vec3 p = vec3(gl_FragCoord.xy / uSize, uZ);
  if (uMode == 0) {
    float wf = worleyFbm(p, 4.0);
    float pf = perlinFbm(p, 4.0);
    // Perlin billows, pinched into cells by the Worley noise
    float pw = clamp(wf + pf * (1.0 - wf) - 0.35, 0.0, 1.0) / 0.65;
    o = vec4(pw, wf, worleyFbm(p, 8.0), worleyFbm(p, 16.0));
  } else {
    o = vec4(worleyFbm(p, 2.0), worleyFbm(p, 4.0), worleyFbm(p, 8.0), 1.0);
  }
}
`

const FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform vec2 uRes;
uniform float uTime;
uniform float uFrame;
uniform vec3 uCamPos;
uniform mat3 uCamMat;
uniform vec3 uSunDir;      // the sun by day, the moon by night
uniform vec3 uMoonDir;
uniform float uNight;      // 0 day, 1 night
uniform float uReveal;     // brief fade-in from a pale haze
uniform float uBlend;      // how much of the last frame to keep
uniform sampler3D uShape;
uniform sampler3D uDetail;
uniform sampler2D uHistory;
uniform vec3 uOffset;      // where in the noise the scene sits
uniform sampler2D uSanta;  // Santa's sprite: animation frames stacked top to bottom
uniform float uSantaOn;     // his opacity: he fades in and out, as well as hiding in cloud
uniform vec3 uSantaC;      // centre of his sprite, and its unit axes, facing the camera
uniform vec3 uSantaR;
uniform vec3 uSantaU;
uniform vec2 uSantaSize;
uniform float uSantaFrame;
uniform vec2 uSantaNose;   // Rudolph's nose, in sprite coordinates

out vec4 outColor;

const float BASE = ${CLOUD_BASE.toFixed(2)};
const float TOP = ${CLOUD_TOP.toFixed(2)};
const float CIRRUS = ${CIRRUS_HEIGHT.toFixed(2)};
const float CAM_Y = ${CAM_HEIGHT.toFixed(2)};
const vec4 PATH = vec4(${PATH.map((v) => v.toFixed(4)).join(', ')});
const float SIGMA = 2.0;      // extinction at full density, per world unit, for light
const float SIGMA_VIEW = 7.0; // and along the view ray: denser, so silhouettes are crisp
const float PI = 3.14159265;
// Lights and haze, by day and by night (blended in main by uNight)
vec3 SUN, AMB_TOP, AMB_BOT, HAZE;
const float HAZE_DENSITY = 0.0045;
const float MAX_T = 650.0;

// Interleaved gradient noise: an even, low-discrepancy jitter per pixel
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float remap(float x, float a, float b, float c, float d) {
  return c + (x - a) / (b - a) * (d - c);
}

float pathX(float z) {
  return PATH.x * sin(z * PATH.y) + PATH.z * sin(z * PATH.w);
}

// Display-space sky: deep blue overhead, paling into haze at the horizon
vec3 skyColor(vec3 rd) {
  float h = max(rd.y, 0.0);
  vec3 zenith = mix(vec3(0.37, 0.54, 0.80), vec3(0.025, 0.04, 0.10), uNight);
  vec3 col = mix(HAZE, zenith, pow(smoothstep(0.0, 0.9, h), 0.55));
  float s = max(dot(rd, uSunDir), 0.0);
  col += (vec3(0.12, 0.11, 0.08) * pow(s, 6.0) + vec3(0.25) * pow(s, 300.0)) * (1.0 - uNight);
  if (uNight > 0.0) {
    // Stars: one at a random spot in some cells of a grid on the sky, twinkling
    vec3 q = rd * 260.0;
    vec3 id = floor(q);
    vec3 r = fract(sin(vec3(dot(id, vec3(127.1, 311.7, 74.7)), dot(id, vec3(269.5, 183.3, 246.1)), dot(id, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float star = step(0.93, r.x) * smoothstep(0.16, 0.0, length(fract(q) - 0.2 - r * 0.6));
    star *= (0.35 + 0.65 * r.y) * (0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * r.z) + r.y * 40.0));
    col += vec3(0.85, 0.9, 1.0) * star * 1.4 * smoothstep(0.04, 0.3, h);
    // The moon (its halo is added over the haze, in moonGlow)
    float m = max(dot(rd, uMoonDir), 0.0);
    col = mix(col, vec3(0.97, 0.96, 0.9), smoothstep(0.99982, 0.99988, m));
    col = mix(mix(HAZE, zenith, pow(smoothstep(0.0, 0.9, h), 0.55)), col, uNight);
  }
  return col;
}

// The soft light round the moon, over sky and haze alike
vec3 moonGlow(vec3 rd) {
  float m = max(dot(rd, uMoonDir), 0.0);
  return (vec3(0.16, 0.2, 0.32) * pow(m, 40.0) + vec3(0.08, 0.1, 0.18) * pow(m, 6.0)) * uNight;
}

// High, thin cloud on a flat layer: broad faint veils and fibres combed by the wind
float cirrus(vec3 ro, vec3 rd) {
  if (rd.y < 0.02) return 0.0;
  vec2 uv = (ro + rd * ((CIRRUS - ro.y) / rd.y)).xz;
  uv += vec2(uTime * 0.9, uTime * 0.2);
  uv = mat2(0.8, -0.6, 0.6, 0.8) * uv;
  vec2 warp = textureLod(uShape, vec3(uv * 0.0012, 0.6), 0.0).gb - 0.48;
  vec2 w = uv + warp * 120.0;
  float veil = textureLod(uShape, vec3(w * 0.0016, 0.21), 0.0).r;
  veil = smoothstep(0.5, 0.95, veil);
  float fibre = textureLod(uDetail, vec3(w.x * 0.0013, w.y * 0.012, 0.37), 0.0).r;
  fibre = smoothstep(0.42, 0.75, fibre) * smoothstep(0.1, 0.6, veil);
  return clamp(veil * 0.5 + fibre * 0.4, 0.0, 0.8) * smoothstep(0.02, 0.3, rd.y);
}

// Cumulus "raw" density at p, before it is sharpened: the view ray sharpens it a
// lot (crisp outlines), lighting only a little (soft, rounded shading). The
// cheap version skips the detail erosion. t is the distance from the eye.
float density(vec3 p, bool full, float t) {
  float h = (p.y - BASE) / (TOP - BASE);
  if (h < 0.0 || h > 1.0) return 0.0;

  vec3 wind = vec3(uTime * 0.4, 0.0, uTime * 0.15);
  vec3 q = p + wind + uOffset;
  // Squashed a little vertically, so the heaps climb rather than sprawl
  vec4 s = textureLod(uShape, q * vec3(0.012, 0.0095, 0.012), 0.0);
  float wf = s.g * 0.625 + s.b * 0.25 + s.a * 0.125;
  // Spread to roughly 0..1 (measured: the remap leaves it bunched in 0.6..0.9)
  float base = clamp((remap(s.r, wf - 1.0, 1.0, 0.0, 1.0) - 0.6) / 0.3, 0.0, 1.0);

  // A much larger pattern gathers the towers into clusters, with open valleys between
  float big = textureLod(uShape, q * 0.0035 + vec3(0.41, 0.17, 0.63), 0.0).r;
  float coverage = clamp(0.4 + (big - 0.62) * 1.6, 0.05, 0.8);
  // ...and the floor of the layer is a near-unbroken sea of cloud
  coverage = mix(coverage, 0.92, 1.0 - smoothstep(0.04, 0.2, h));

  // Flat bases; heaps that round off and taper as they climb
  float shape = smoothstep(0.0, 0.03, h) * smoothstep(1.0, 0.3, h);
  float d = remap(base * shape, 1.0 - coverage, 1.0, 0.0, 1.0);

  // Keep the flight corridor clear, and open to the sky above; its walls are
  // wobbled so they read as cloud
  vec2 off = vec2(p.x - pathX(p.z), min(p.y - CAM_Y, 0.0) * 1.4);
  float cr = length(off) + (base - 0.5) * 14.0;
  d -= (1.0 - smoothstep(12.0, 30.0, cr)) * 1.2;

  if (d <= 0.0) return 0.0;
  if (!full) return d;

  // Two scales of erosion: lobes, and the small cauliflower bumps on them.
  // Close up, a finer octave still keeps passing walls billowing at their scale.
  vec3 qd = q + wind * 0.4;
  vec3 dn = textureLod(uDetail, qd * 0.04, 0.0).rgb;
  vec3 fn = textureLod(uDetail, qd * 0.13 + vec3(0.5, 0.2, 0.8), 0.0).rgb;
  float df = (dn.r * 0.6 + dn.g * 0.4) * 0.62 + (fn.r * 0.6 + fn.g * 0.4) * 0.38;
  float near = 1.0 - smoothstep(15.0, 45.0, t);
  if (near > 0.0) {
    vec3 xn = textureLod(uDetail, qd * 0.38 + vec3(0.3, 0.7, 0.1), 0.0).rgb;
    df = mix(df, df * 0.55 + (xn.r * 0.6 + xn.g * 0.4) * 0.45, near);
  }
  // Inverted Worley makes rounded bumps; only the very bottom stays ragged
  float dmod = mix(df, 1.0 - df, clamp(h * 12.0, 0.0, 1.0));
  d = remap(d, dmod * (0.32 + 0.1 * near), 1.0, 0.0, 1.0);
  return max(d, 0.0);
}

// How opaque cloud looks along the view ray. Most cloud turns solid quickly,
// for crisp cumulus outlines, but a slow, large pattern softens some clouds so
// their outer layers are translucent veils
float viewDensity(float raw, vec3 p) {
  vec3 q = p + vec3(uTime * 0.4, 0.0, uTime * 0.15) + uOffset;
  float wisp = smoothstep(0.3, 0.7, textureLod(uShape, q * 0.0021 + vec3(0.7, 0.3, 0.5), 0.0).g);
  float x = clamp(raw / mix(0.16, 0.6, wisp), 0.0, 1.0);
  return pow(x, mix(1.2, 1.8, wisp));
}
float lightDensity(float raw) { return min(raw * 4.0, 1.0); }

// Santa where this ray meets his sprite's plane: premultiplied colour and
// coverage, already lit and hazed, plus Rudolph's glow at night. Returns the
// distance along the ray, or -1 if it misses.
float santa(vec3 ro, vec3 rd, vec3 hz, out vec4 sc, out vec3 glow) {
  sc = vec4(0.0);
  glow = vec3(0.0);
  if (uSantaOn <= 0.0) return -1.0;
  vec3 n = normalize(uSantaC - ro);
  float den = dot(rd, n);
  if (den < 0.2) return -1.0;
  float ts = dot(uSantaC - ro, n) / den;
  vec3 q = ro + rd * ts - uSantaC;
  vec2 st = vec2(dot(q, uSantaR), dot(q, uSantaU)) / uSantaSize + 0.5;
  // The glow spreads past the sprite's edge
  vec2 dn = (st - uSantaNose) * uSantaSize;
  float g = exp(-dot(dn, dn) * 1.6) + 0.2 * exp(-dot(dn, dn) * 0.15);
  glow = vec3(1.0, 0.2, 0.14) * g * uNight * 1.3 * uSantaOn;
  if (st.x < 0.0 || st.x > 1.0 || st.y < 0.0 || st.y > 1.0) return glow.r > 0.002 ? ts : -1.0;
  // Mip level from how many sprite texels land on a pixel
  float px = uRes.y / (1.3 * ts);
  float lod = log2(max(${SANTA_W}.0 / uSantaSize.x / px, 1.0));
  vec2 tuv = vec2(st.x, (uSantaFrame + 1.0 - st.y) / ${SANTA_FRAMES}.0);
  sc = textureLod(uSanta, tuv, lod) * uSantaOn;
  // Lit by the sun, or by the moon (dim and blue); then the haze at his distance
  vec3 lit = sc.rgb * mix(vec3(1.0, 0.97, 0.92), vec3(0.2, 0.24, 0.38), uNight);
  float fog = 1.0 - exp(-ts * HAZE_DENSITY);
  sc.rgb = mix(lit, hz * sc.a, fog);
  glow *= 1.0 - fog * 0.6;
  return ts;
}

float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}

// A forward lobe for light through thin edges, a back lobe for sunlit faces
float phase(float c, float k) {
  // (by moonlight, softer silver linings)
  return mix(hg(c, 0.65 * k), hg(c, -0.25 * k), mix(0.3, 0.5, uNight)) * 4.0 * PI;
}

void main() {
  SUN = mix(vec3(1.0, 0.98, 0.94) * 3.6, vec3(0.62, 0.72, 0.98) * 1.0, uNight);
  AMB_TOP = mix(vec3(0.95, 1.05, 1.32), vec3(0.085, 0.11, 0.21), uNight);
  AMB_BOT = mix(vec3(0.52, 0.60, 0.82), vec3(0.035, 0.045, 0.1), uNight);
  HAZE = mix(vec3(0.80, 0.86, 0.94), vec3(0.06, 0.08, 0.16), uNight);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamMat * vec3(uv, 1.3));

  vec3 sky = skyColor(rd);
  vec3 bg = mix(sky, mix(vec3(0.97, 0.98, 1.0), vec3(0.2, 0.24, 0.36), uNight), cirrus(ro, rd));
  // Rays that leave the layer below the horizon end in haze, as do those that
  // skim the horizon
  // The haze along this ray, lit round the moon at night
  vec3 hz = HAZE + moonGlow(rd);
  bg = mix(bg + moonGlow(rd), hz, rd.y > 0.0 ? 1.0 - smoothstep(0.0, 0.12, rd.y) : 1.0);

  vec3 L = uSunDir;
  float cosL = dot(rd, L);
  vec3 col = vec3(0.0);
  float T = 1.0;

  // Santa is laid in at his depth: cloud nearer than him hides him, cloud beyond doesn't
  vec4 sc;
  vec3 glow;
  float ts = santa(ro, rd, hz, sc, glow);

  // March from the eye to where the ray leaves the layer, or the haze swallows it
  float t = 0.0;
  float tEnd = min(rd.y > 0.0 ? (TOP - ro.y) / max(rd.y, 1e-4) : (BASE - ro.y) / min(rd.y, -1e-4), MAX_T);
  float jitter = ign(gl_FragCoord.xy + 5.588238 * mod(uFrame, 64.0));
  t += jitter * 0.6;
  // Coarse steps through clear air; on touching cloud, back up and go fine
  bool fine = false;
  int empty = 0;
  float tFine = 0.0; // never back up past ground already marched finely

  for (int i = 0; i < 260; i++) {
    if (ts > 0.0 && t >= ts) {
      col += T * (sc.rgb + glow); // the nose glows in front of him, lighting his face
      T *= 1.0 - sc.a;
      ts = -1.0;
    }
    if (t > tEnd || T < 0.01) break;
    float dt = clamp(0.05 + t * 0.009, 0.2, 3.5);
    vec3 p = ro + rd * t;
    if (!fine) {
      if (density(p, false, t) > 0.0) { fine = true; empty = 0; t = max(t - dt * 3.0, tFine); }
      else t += dt * 3.0;
      continue;
    }
    float raw = density(p, true, t);
    float d = viewDensity(raw, p);
    tFine = t + dt;
    if (d > 0.001) {
      empty = 0;
      // March toward the sun for the optical depth between it and this point
      float od = 0.0;
      float ls = 0.35;
      vec3 lp = p + L * ls * jitter;
      for (int j = 0; j < 6; j++) {
        lp += L * ls;
        // The first step sees the fine detail, so billows shade themselves
        od += lightDensity(density(lp, j < 1, t)) * ls;
        ls *= 1.85;
      }

      // Multiple scattering, approximated as dimmer, wider, more penetrating octaves
      float sun = 0.0;
      float a = 1.0, b = 1.0, c = 1.0;
      for (int k = 0; k < 3; k++) {
        sun += b * exp(-od * SIGMA * a) * phase(cosL, c);
        a *= 0.4; b *= 0.55; c *= 0.5;
      }
      // Dark creases between sunlit billows ("powder")
      sun *= mix(1.0, 1.0 - exp(-lightDensity(raw) * SIGMA * 3.0), 0.35);

      // Sky light, shadowed by whatever cloud sits overhead
      float hgt = clamp((p.y - BASE) / (TOP - BASE), 0.0, 1.0);
      float up = lightDensity(density(p + vec3(0.0, 2.0, 0.0), false, t)) + lightDensity(density(p + vec3(0.0, 6.0, 0.0), false, t)) * 1.5;
      vec3 ambient = mix(AMB_BOT, AMB_TOP, hgt) * mix(0.8, 1.0, exp(-up * 0.5));

      vec3 light = 1.0 - exp(-(SUN * sun + ambient) * 1.1);
      // Distance melts everything into the haze
      light = mix(light, hz, 1.0 - exp(-t * HAZE_DENSITY));

      float tr = exp(-d * SIGMA_VIEW * dt);
      col += T * (1.0 - tr) * light;
      T *= tr;
    } else if (++empty > 5) {
      fine = false;
    }
    t += dt;
  }

  if (ts > 0.0) {
    col += T * (sc.rgb + glow); // the nose glows in front of him, lighting his face
    T *= 1.0 - sc.a;
  }

  // Whatever the march didn't reach is haze too, if it was far enough
  bg = mix(bg, hz, t >= MAX_T ? 1.0 - exp(-MAX_T * HAZE_DENSITY) : 0.0);
  col += T * bg;
  col = mix(mix(vec3(0.86, 0.9, 0.96), HAZE, uNight), col, uReveal);

  vec2 qq = gl_FragCoord.xy / uRes;
  col *= 0.92 + 0.08 * pow(16.0 * qq.x * qq.y * (1.0 - qq.x) * (1.0 - qq.y), 0.2);

  vec3 hist = texelFetch(uHistory, ivec2(gl_FragCoord.xy), 0).rgb;
  outColor = vec4(mix(col, hist, uBlend), 1.0);
}
`

// Copies the accumulated frame to the screen, dithered against banding
const BLIT = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
out vec4 o;
void main() {
  vec3 c = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0).rgb;
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  o = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn(gl.getShaderInfoLog(s))
    return null
  }
  return s
}

function program(gl, fsSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc)
  if (!vs || !fs) return null
  const p = gl.createProgram()
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.linkProgram(p)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(p))
    return null
  }
  return p
}

// Bake a tileable noise volume on the GPU, one slice at a time
function bakeVolume(gl, bake, size, mode) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, tex)
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, size, size, size)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT)

  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.useProgram(bake)
  gl.uniform1f(gl.getUniformLocation(bake, 'uSize'), size)
  gl.uniform1i(gl.getUniformLocation(bake, 'uMode'), mode)
  const uZ = gl.getUniformLocation(bake, 'uZ')
  gl.viewport(0, 0, size, size)
  for (let z = 0; z < size; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z)
    gl.uniform1f(uZ, (z + 0.5) / size)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(fbo)
  return tex
}

// Camera basis for a yaw/pitch/roll; looks toward -z at yaw 0
function cameraBasis(yaw, pitch, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const f = [sy * cp, sp, -cy * cp]
  const r0 = [cy, 0, sy]
  const u0 = [
    r0[1] * f[2] - r0[2] * f[1],
    r0[2] * f[0] - r0[0] * f[2],
    r0[0] * f[1] - r0[1] * f[0],
  ]
  const cr = Math.cos(roll), sr = Math.sin(roll)
  const r = r0.map((v, i) => v * cr + u0[i] * sr)
  const u = u0.map((v, i) => v * cr - r0[i] * sr)
  return { f, r, u, mat: new Float32Array([...r, ...u, ...f]) }
}

// Heading along the flight path at z: travelling toward -z, sideways by the slope
const headingAt = (z) => Math.atan(-pathSlope(z))

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l) }
const easeOut = (x) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3)

export default function Cloudscape({ className }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas && canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) return

    const prog = program(gl, FRAG)
    const bake = program(gl, BAKE)
    const blit = program(gl, BLIT)
    if (!prog || !bake || !blit) return

    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    const shapeTex = bakeVolume(gl, bake, SHAPE_SIZE, 0)
    const detailTex = bakeVolume(gl, bake, DETAIL_SIZE, 1)
    gl.deleteProgram(bake)

    gl.useProgram(prog)
    const U = (n) => gl.getUniformLocation(prog, n)
    const u = {
      res: U('uRes'), time: U('uTime'), frame: U('uFrame'), camPos: U('uCamPos'), camMat: U('uCamMat'),
      reveal: U('uReveal'),
      blend: U('uBlend'), sunDir: U('uSunDir'), night: U('uNight'),
      santaOn: U('uSantaOn'), santaC: U('uSantaC'), santaR: U('uSantaR'), santaU: U('uSantaU'),
      santaFrame: U('uSantaFrame'), santaNose: U('uSantaNose'),
    }
    gl.uniform1i(U('uShape'), 0)
    gl.uniform1i(U('uDetail'), 1)
    gl.uniform1i(U('uHistory'), 2)
    gl.uniform3f(U('uMoonDir'), ...norm(MOON_DIR))
    const sunDir = norm(SUN_DIR)
    const moonDir = norm(MOON_DIR)
    gl.uniform3f(U('uOffset'), ...NOISE_OFFSET)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_3D, shapeTex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_3D, detailTex)
    gl.uniform1i(U('uSanta'), 4)
    gl.uniform2f(U('uSantaSize'), ...SANTA_SIZE)
    gl.uniform1f(u.santaOn, 0)

    // Santa's sprite, drawn and uploaded only when he is coming
    const reduceMotionNow = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let santaTex = null
    if (santaSeason() && !reduceMotionNow) {
      santaTex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, santaTex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawSanta())
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    gl.useProgram(blit)
    gl.uniform1i(gl.getUniformLocation(blit, 'uSrc'), 3)

    // Two frames, ping-ponged: each draw blends into one while reading the other
    const half = !!gl.getExtension('EXT_color_buffer_float')
    const targets = [0, 1].map(() => ({ tex: gl.createTexture(), fbo: gl.createFramebuffer() }))
    let cur = 0
    let history = false
    const sizeTargets = (w, h) => {
      // A unit no sampler reads, so the frames being resized never sit on Santa's
      gl.activeTexture(gl.TEXTURE5)
      for (const tg of targets) {
        gl.bindTexture(gl.TEXTURE_2D, tg.tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fbo)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tg.tex, 0)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      history = false
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Resolution: close to native, capped for very dense screens; steps down only if slow
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const maxScale = (window.innerWidth < 700 ? 0.6 : 0.8) * dpr
    let scale = maxScale
    // Behind the frosted content the sky needs less detail: lighter resolution and frame rate
    let background = false
    const BACKGROUND_FACTOR = 0.6
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const s = background ? scale * BACKGROUND_FACTOR : scale
      canvas.width = Math.max(1, Math.round(r.width * s))
      canvas.height = Math.max(1, Math.round(r.height * s))
      gl.viewport(0, 0, canvas.width, canvas.height)
      sizeTargets(canvas.width, canvas.height)
    }
    resize()
    // Resizing clears the canvas, so always draw straight after
    let needsResize = false
    const ro = new ResizeObserver(() => {
      resize()
      settle()
    })
    ro.observe(canvas)

    // Day or night follows the page's theme, fading from one to the other
    const isNight = () => document.documentElement.dataset.theme === 'night'
    let night = isNight() ? 1 : 0
    let nightTarget = night
    const themeWatch = new MutationObserver(() => {
      nightTarget = isNight() ? 1 : 0
      if (reduceMotion) { night = nightTarget; settle() }
    })
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    const INTRO = !reduceMotion
    const start = performance.now()
    let raf = 0
    let running = false
    let visible = true
    let last = start
    let frameAvg = 16
    let slow = 0
    let frame = 0
    // Santa flies along a heading that follows the camera's only slowly, so he
    // drifts across the view as the camera turns rather than turning with it
    let santaYaw = null
    let santaDone = !santaTex

    const draw = (now, advance = true) => {
      if (needsResize) { needsResize = false; resize() }
      const t = (now - start) / 1000
      const frameMs = now - last
      if (advance) last = now

      // Fly the path, looking a little ahead along it and banking into its turns
      const z = reduceMotion ? 0 : -t * FLY_SPEED
      const yaw = headingAt(z - 10)
      const roll = Math.max(-0.14, Math.min(0.14, (yaw - headingAt(z - 30)) * 1.6))
      const cam = cameraBasis(yaw, -0.03, roll)
      const camPos = [pathX(z), CAM_HEIGHT + (reduceMotion ? 0 : 1.5 * Math.sin(t * 0.13)), z]

      const dst = targets[cur]
      const src = targets[1 - cur]
      gl.useProgram(prog)
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, src.tex)
      gl.uniform2f(u.res, canvas.width, canvas.height)
      gl.uniform1f(u.time, t + 20)
      gl.uniform1f(u.frame, frame++)
      gl.uniform3f(u.camPos, ...camPos)
      gl.uniformMatrix3fv(u.camMat, false, cam.mat)
      gl.uniform1f(u.reveal, INTRO ? easeOut(t / 1.2) : 1)
      if (advance && night !== nightTarget) {
        const step = Math.min(frameMs, 100) / 1000 / NIGHT_EASE
        night = nightTarget > night ? Math.min(nightTarget, night + step) : Math.max(nightTarget, night - step)
      }
      const n = night * night * (3 - 2 * night)
      gl.uniform1f(u.night, n)
      gl.uniform3f(u.sunDir, ...norm(sunDir.map((v, i) => v + (moonDir[i] - v) * n)))
      // Keep about 60ms of history, so slow frames don't smear as the camera moves
      const keep = !history ? 0 : advance ? Math.min(0.82, Math.exp(-Math.max(frameMs, 1) / 60)) : 0.85
      gl.uniform1f(u.blend, keep)

      if (!santaDone && t > SANTA_DELAY) {
        if (santaYaw === null) santaYaw = yaw
        if (advance) santaYaw += (yaw - santaYaw) * Math.min(1, Math.min(frameMs, 100) / 4000)
        // His arc spans most of the view (wider than a narrow phone screen)
        const halfView = Math.atan((0.5 * canvas.width) / canvas.height / 1.3)
        const span = Math.max(halfView * 0.85, 0.35)
        const theta = -span + (t - SANTA_DELAY) * SANTA_RATE
        const k = (theta + span) / (2 * span) // 0..1 along the flight
        if (k >= 1) santaDone = true
        {
          // A parabola in elevation: up out of the cloud tops, over, and back down
          const x = 2 * k - 1
          const el = SANTA_ARC[0] + (SANTA_ARC[1] - SANTA_ARC[0]) * (1 - x * x) + 0.004 * Math.sin(t * 1.7)
          // ...tilting nose up as he climbs and nose down as he sinks
          const tilt = Math.atan(((SANTA_ARC[1] - SANTA_ARC[0]) * -2 * x) / span) * 0.8
          const fh = [Math.sin(santaYaw), 0, -Math.cos(santaYaw)]
          const rh = [Math.cos(santaYaw), 0, Math.sin(santaYaw)]
          const ce = Math.cos(el)
          const d = [0, 1, 2].map((i) => ce * (Math.cos(theta) * fh[i] + Math.sin(theta) * rh[i]) + (i === 1 ? Math.sin(el) : 0))
          const R0 = norm([-d[2], 0, d[0]])
          const U0 = [R0[1] * d[2] - R0[2] * d[1], R0[2] * d[0] - R0[0] * d[2], R0[0] * d[1] - R0[1] * d[0]]
          const ct = Math.cos(tilt), st = Math.sin(tilt)
          const R = R0.map((v, i) => v * ct + U0[i] * st)
          const Uv = U0.map((v, i) => v * ct - R0[i] * st)
          const C = camPos.map((c, i) => c + d[i] * SANTA_DIST)
          const fade = Math.min(1, k / SANTA_FADE, (1 - k) / SANTA_FADE)
          const opacity = fade * fade * (3 - 2 * fade)
          gl.uniform1f(u.santaOn, santaDone ? 0 : opacity)
          gl.uniform3f(u.santaC, ...C)
          gl.uniform3f(u.santaR, ...R)
          gl.uniform3f(u.santaU, ...Uv)
          const sf = Math.floor(t * 7) % SANTA_FRAMES
          gl.uniform1f(u.santaFrame, sf)
          gl.uniform2f(u.santaNose, NOSE[sf].x, 1 - NOSE[sf].y)
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      history = true

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(blit)
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, dst.tex)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      cur = 1 - cur

      // Adaptive quality: step resolution down if frames are consistently slow
      if (advance && !background && t > 1.5) {
        frameAvg += (frameMs - frameAvg) * 0.1
        slow = frameAvg > 26 ? slow + 1 : 0
        if (slow > 30 && scale > 0.35) { scale = Math.max(0.35, scale * 0.85); slow = 0; needsResize = true }
      }
    }

    // A still frame: accumulate a few jittered passes so it is as clean as a moving one
    const settle = () => {
      const now = performance.now()
      const n = running ? 1 : 10
      for (let i = 0; i < n; i++) draw(now, false)
    }

    let skip = false
    const loop = (now) => {
      skip = background ? !skip : false
      if (!skip) draw(now)
      if (running) raf = requestAnimationFrame(loop)
    }
    const startLoop = () => {
      if (running || !visible) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
    const stopLoop = () => { running = false; cancelAnimationFrame(raf) }


    // Once the hero scrolls away, drop to background quality
    const io = new IntersectionObserver(([entry]) => {
      background = !entry.isIntersecting
      needsResize = true
      if (reduceMotion) settle()
    })
    const sentinel = document.getElementById('sky-sentinel')
    if (sentinel) io.observe(sentinel)

    if (reduceMotion) settle()
    else startLoop()

    return () => {
      stopLoop()
      io.disconnect()
      ro.disconnect()
      themeWatch.disconnect()
      gl.deleteTexture(shapeTex)
      gl.deleteTexture(detailTex)
      if (santaTex) gl.deleteTexture(santaTex)
      for (const tg of targets) { gl.deleteTexture(tg.tex); gl.deleteFramebuffer(tg.fbo) }
      gl.deleteBuffer(buf)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(prog)
      gl.deleteProgram(blit)
    }
  }, [])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
