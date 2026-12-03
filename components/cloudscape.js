import { useEffect, useRef } from 'react'

/*
 * Volumetric golden-hour (or moonlit) clouds.
 *
 * A real 3D scene: a thick layer of cloud between y = 0 and y = CLOUD_TOP,
 * ray-marched through a baked 3D noise texture. The camera sits inside the layer
 * and drifts slowly forward along a channel through the clouds. On load the
 * channel opens around the camera (uOpen). The cursor nudges the view very
 * slightly and is projected into the world (uCursor) for world-space effects.
 */

const NOISE_SIZE = 64
const CLOUD_TOP = 9.0
const CAM_HEIGHT = 4.2
const DRIFT_SPEED = 0.22 // world units per second

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`

const FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform mat3 uCamMat;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uNight;      // 0 = golden hour, 1 = moonlit night
uniform vec3 uCursor;
uniform float uCursorAmt;
uniform float uOpen;       // 0 = inside dense cloud, 1 = channel fully open
uniform float uReveal;     // brief fade-in from a warm white
uniform sampler3D uNoise;

out vec4 outColor;

const float TOP = ${CLOUD_TOP.toFixed(2)};
const vec3 SUN = vec3(1.0, 0.64, 0.38);
const vec3 MOON = vec3(0.62, 0.72, 1.0);

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

vec3 daySky(vec3 rd) {
  float h = rd.y;
  vec3 col = mix(vec3(1.0, 0.70, 0.48), vec3(0.98, 0.56, 0.47), smoothstep(0.0, 0.12, h));
  col = mix(col, vec3(0.27, 0.26, 0.55), smoothstep(0.04, 0.38, h));
  col = mix(col, vec3(0.86, 0.52, 0.50), smoothstep(0.0, -0.3, h));
  float s = max(dot(rd, uSunDir), 0.0);
  col += SUN * (pow(s, 18.0) * 0.25 + pow(s, 120.0) * 0.7 + pow(s, 1600.0) * 6.0);
  return col;
}

vec3 nightSky(vec3 rd) {
  float h = rd.y;
  vec3 col = mix(vec3(0.13, 0.16, 0.30), vec3(0.05, 0.07, 0.17), smoothstep(0.0, 0.25, h));
  col = mix(col, vec3(0.015, 0.02, 0.06), smoothstep(0.2, 0.8, h));
  col = mix(col, vec3(0.08, 0.09, 0.18), smoothstep(0.0, -0.3, h));
  vec3 g = rd * 300.0;
  vec3 cell = floor(g);
  float pick = step(0.986, hash13(cell));
  vec3 jit = vec3(hash13(cell + 1.7), hash13(cell + 3.1), hash13(cell + 5.3)) * 0.5 + 0.25;
  float star = pick * smoothstep(0.3, 0.0, length(fract(g) - jit)) * (0.4 + 0.6 * hash13(cell + 9.0));
  float tw = 0.65 + 0.35 * sin(uTime * (1.2 + hash13(cell + 7.0) * 2.5) + hash13(cell) * 40.0);
  col += star * tw * smoothstep(0.02, 0.25, h) * vec3(0.9, 0.93, 1.0) * 2.2;
  float m = max(dot(rd, uMoonDir), 0.0);
  col += MOON * (pow(m, 12.0) * 0.12 + pow(m, 200.0) * 0.35);
  col += vec3(1.0, 0.98, 0.92) * smoothstep(0.99955, 0.9997, m) * 3.0;
  return col;
}

vec3 skyColor(vec3 rd) {
  return mix(daySky(rd), nightSky(rd), uNight);
}

float density(vec3 p) {
  float h = p.y / TOP;
  if (h < 0.0 || h > 1.0) return 0.0;

  vec3 wind = vec3(uTime * 0.03, 0.0, uTime * 0.012);
  // Two samples at unrelated scales, so the tiling texture never visibly repeats
  float base = mix(
    texture(uNoise, (p + wind) * 0.034).r,
    texture(uNoise, (p + wind) * 0.0213 + vec3(0.37, 0.11, 0.73)).r,
    0.38);
  // Averaging flattens the noise; stretch it back to the original contrast
  base = (base - 0.46) * 1.37 + 0.46;
  float shape = smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.75, h);
  float coverage = 0.58;
  float d = (base - (1.0 - coverage)) / coverage * shape - h * 0.06;

  // A clear bubble that travels with the camera, stretched a little along the
  // direction of travel. Its edge is wobbled by the noise so it reads as cloud.
  vec3 rel = p - uCamPos;
  float cr = length(vec3(rel.x, rel.y, rel.z * 0.6)) + (base - 0.5) * 1.6;
  d -= smoothstep(2.6, 0.4, cr) * 0.9 * uOpen;

  // A faint parting where the cursor points
  d -= smoothstep(2.2, 0.3, length(p - uCursor)) * 0.22 * uCursorAmt;

  if (d <= 0.0) return 0.0;

  float detail = texture(uNoise, (p + wind * 1.8) * 0.13).g;
  d -= (1.0 - detail) * 0.19 * (1.0 - d);
  return clamp(d * 3.0, 0.0, 1.0);
}

float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159 * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamMat * vec3(uv, 1.3));

  vec3 sky = skyColor(rd);
  vec3 L = normalize(mix(uSunDir, uMoonDir, uNight));
  vec3 lightCol = mix(SUN * 3.0, MOON * 1.4, uNight);
  float cosL = dot(rd, L);
  float phase = mix(hg(cosL, 0.55), hg(cosL, -0.25), 0.35) * 4.0;

  vec3 col = vec3(0.0);
  float T = 1.0;
  const float MAX_T = 55.0;
  float t = 0.05 + 0.12 * hash13(vec3(gl_FragCoord.xy, 1.0));

  for (int i = 0; i < 96; i++) {
    if (t > MAX_T || T < 0.02) break;
    vec3 p = ro + rd * t;
    if ((p.y > TOP && rd.y > 0.0) || (p.y < 0.0 && rd.y < 0.0)) break;

    // Steps grow with distance: detail up close, reach far away
    float dt = 0.09 + t * 0.034;
    float d = density(p);
    if (d > 0.002) {
      float ld = density(p + L * 0.35) + density(p + L * 1.1) * 0.8;
      float beer = exp(-ld * 1.5);
      float powder = 1.0 - exp(-d * 6.0);
      float hgt = clamp(p.y / TOP, 0.0, 1.0);
      vec3 ambient = mix(
        mix(vec3(0.46, 0.33, 0.42), vec3(0.82, 0.66, 0.74), hgt),
        mix(vec3(0.035, 0.045, 0.10), vec3(0.11, 0.14, 0.27), hgt),
        uNight);
      vec3 light = lightCol * beer * mix(1.0, powder, 0.6) * phase + ambient;
      light = mix(light, sky * 1.05, 1.0 - exp(-t * 0.035));

      float a = 1.0 - exp(-d * dt * 3.2);
      col += T * a * light;
      T *= 1.0 - a;
      t += dt;
    } else {
      t += dt * 1.6;
    }
  }

  col += T * sky;

  col = 1.0 - exp(-col * 1.25);
  col = pow(col, vec3(0.92, 0.96, 1.02));
  col = mix(mix(vec3(1.0, 0.93, 0.86), vec3(0.10, 0.12, 0.22), uNight), col, uReveal);

  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.84 + 0.16 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.18);

  outColor = vec4(col, 1.0);
}
`

// Tileable value-noise fBm baked into a 3D texture.
// R: billowy low-frequency shape, G: higher-frequency detail.
function bakeNoise(size) {
  let seed = 1337
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const lattices = [4, 8, 16, 32].map((n) => {
    const a = new Float32Array(n * n * n)
    for (let i = 0; i < a.length; i++) a[i] = rand()
    return { n, a }
  })
  const smooth = (x) => x * x * (3 - 2 * x)
  const lerp = (p, q, t) => p + (q - p) * t
  const sample = ({ n, a }, x, y, z) => {
    const fx = x * n, fy = y * n, fz = z * n
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz)
    const tx = smooth(fx - ix), ty = smooth(fy - iy), tz = smooth(fz - iz)
    const at = (i, j, k) => a[((i % n) * n + (j % n)) * n + (k % n)]
    const x0 = ix % n, y0 = iy % n, z0 = iz % n
    const x1 = x0 + 1, y1 = y0 + 1, z1 = z0 + 1
    return lerp(
      lerp(lerp(at(x0, y0, z0), at(x1, y0, z0), tx), lerp(at(x0, y1, z0), at(x1, y1, z0), tx), ty),
      lerp(lerp(at(x0, y0, z1), at(x1, y0, z1), tx), lerp(at(x0, y1, z1), at(x1, y1, z1), tx), ty),
      tz
    )
  }
  const data = new Uint8Array(size * size * size * 4)
  let o = 0
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size, w = z / size
        const n0 = sample(lattices[0], u, v, w)
        const n1 = sample(lattices[1], u, v, w)
        const n2 = sample(lattices[2], u, v, w)
        const n3 = sample(lattices[3], u, v, w)
        const billow = 1 - Math.abs(n0 * 2 - 1) * 0.35
        const shape = (n0 * 0.55 + n1 * 0.28 + n2 * 0.17) * billow
        const detail = n2 * 0.6 + n3 * 0.4
        data[o++] = Math.min(255, Math.max(0, shape * 255))
        data[o++] = Math.min(255, Math.max(0, detail * 255))
        data[o++] = 0
        data[o++] = 255
      }
    }
  }
  return data
}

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

// Camera basis for a yaw/pitch; looks toward -z at yaw 0
function cameraBasis(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const f = [sy * cp, sp, -cy * cp]
  const r = [cy, 0, sy]
  const u = [
    r[1] * f[2] - r[2] * f[1],
    r[2] * f[0] - r[0] * f[2],
    r[0] * f[1] - r[1] * f[0],
  ]
  return { f, r, u, mat: new Float32Array([...r, ...u, ...f]) }
}

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l) }
const easeInOut = (x) => { const c = Math.min(Math.max(x, 0), 1); return c * c * (3 - 2 * c) }
const easeOut = (x) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3)

export default function Cloudscape({ className }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas && canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_3D, tex)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, bakeNoise(NOISE_SIZE))
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT)

    const U = (n) => gl.getUniformLocation(prog, n)
    const u = {
      res: U('uRes'), time: U('uTime'), camPos: U('uCamPos'), camMat: U('uCamMat'),
      sun: U('uSunDir'), moon: U('uMoonDir'), night: U('uNight'),
      cursor: U('uCursor'), cursorAmt: U('uCursorAmt'), open: U('uOpen'), reveal: U('uReveal'),
    }
    gl.uniform1i(U('uNoise'), 0)
    gl.uniform3f(u.moon, ...norm([0.26, 0.24, -1.0]))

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
      // Sun left of centre on wide screens, centred on narrow ones
      const aspect = r.width / Math.max(1, r.height)
      gl.uniform3f(u.sun, ...norm([-0.1 * Math.min(1, Math.max(0, aspect - 0.6)), 0.11, -1.0]))
    }
    resize()
    // Resizing clears the canvas, so always draw straight after
    let needsResize = false
    const ro = new ResizeObserver(() => {
      resize()
      draw(performance.now(), false)
    })
    ro.observe(canvas)

    // Cursor: heavily smoothed and only a small influence
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, amt: 0, tamt: 0 }
    const onMove = (e) => {
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1
      ptr.ty = 1 - (e.clientY / window.innerHeight) * 2
      ptr.tamt = 1
    }
    const onLeave = () => { ptr.tamt = 0 }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)

    // Night follows the page theme and eases between the two
    const isNight = () => document.documentElement.dataset.theme === 'night'
    let night = isNight() ? 1 : 0
    let nightTarget = night

    const INTRO = reduceMotion ? 0 : 5
    const start = performance.now()
    let raf = 0
    let running = false
    let visible = true
    let last = start
    let frameAvg = 16
    let slow = 0

    const draw = (now, advance = true) => {
      if (needsResize) { needsResize = false; resize() }
      const t = (now - start) / 1000
      const frameMs = now - last
      if (advance) last = now

      // Time-based easing so it feels the same at any frame rate
      const dt = advance ? Math.min(frameMs, 100) / 1000 : 0
      const k = 1 - Math.exp(-dt * 0.7)          // cursor: ~1.5s to settle
      ptr.x += (ptr.tx - ptr.x) * k
      ptr.y += (ptr.ty - ptr.y) * k
      ptr.amt += (ptr.tamt - ptr.amt) * k
      night = reduceMotion ? nightTarget : night + (nightTarget - night) * (1 - Math.exp(-dt * 1.1))

      const open = INTRO ? 0.15 + 0.85 * easeInOut(t / INTRO) : 1
      const cam = cameraBasis(ptr.x * 0.03, 0.05 + ptr.y * 0.015)
      const camPos = [0, CAM_HEIGHT, reduceMotion ? 0 : -t * DRIFT_SPEED]

      // Cursor in the world: a point a few units out along its ray
      const aspect = canvas.width / canvas.height
      const dir = norm([0, 1, 2].map((i) => cam.r[i] * ptr.tx * 0.5 * aspect + cam.u[i] * ptr.ty * 0.5 + cam.f[i] * 1.3))
      const cursor = camPos.map((c, i) => c + dir[i] * 7)

      gl.uniform2f(u.res, canvas.width, canvas.height)
      gl.uniform1f(u.time, t + 20)
      gl.uniform3f(u.camPos, ...camPos)
      gl.uniformMatrix3fv(u.camMat, false, cam.mat)
      gl.uniform3f(u.cursor, ...cursor)
      gl.uniform1f(u.cursorAmt, ptr.amt * open)
      gl.uniform1f(u.night, night * night * (3 - 2 * night))
      gl.uniform1f(u.open, open)
      gl.uniform1f(u.reveal, INTRO ? easeOut(t / 1.2) : 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      // Adaptive quality: step resolution down if frames are consistently slow
      if (advance && !background && t > 1.5) {
        frameAvg += (frameMs - frameAvg) * 0.1
        slow = frameAvg > 26 ? slow + 1 : 0
        if (slow > 30 && scale > 0.35) { scale = Math.max(0.35, scale * 0.85); slow = 0; needsResize = true }
      }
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

    const mo = new MutationObserver(() => {
      nightTarget = isNight() ? 1 : 0
      if (reduceMotion) draw(performance.now())
    })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    // Once the hero scrolls away, drop to background quality
    const io = new IntersectionObserver(([entry]) => {
      background = !entry.isIntersecting
      needsResize = true
      if (reduceMotion) draw(performance.now(), false)
    })
    const sentinel = document.getElementById('sky-sentinel')
    if (sentinel) io.observe(sentinel)

    if (reduceMotion) draw(performance.now())
    else startLoop()

    return () => {
      stopLoop()
      io.disconnect()
      ro.disconnect()
      mo.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      gl.deleteTexture(tex)
      gl.deleteProgram(prog)
    }
  }, [])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}
