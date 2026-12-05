/*
 * Château de Paraza and the land round it, drawn with three.js.
 *
 * Everything was built and lit in Blender, its lighting baked into textures
 * (and, for the far hills, into vertex colours), so here it is drawn unlit:
 * what you see is the Cycles render, from any angle. Live touches are added
 * on top: a sky, haze that melts the hills into it, clouds and birds.
 *
 * In the card the valley fills a window behind a copy of the wedding site's
 * hero; opened, that window grows to the whole screen and the pointer turns
 * the view within limits. (A vignette that dissolves the estate into the page
 * is still here, as "reveal" below 1, though no view uses it now.)
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

const DIR = '/models/chateau'
export const ASPECT = 1.5 // the card still's width : height
// The card's framing: its still is ASPECT wide with this horizontal field of
// view, and the card shows it as an image "cover"s its box (see frameCard)
const CARD_HFOV = 50

// Blender metres to scene units: 1 unit is 100 m. Blender (x, y, z) is three (x, z, -y).
const S = 0.01
const at = (x, y, z = 0) => new THREE.Vector3(x * S, z * S, -y * S)
const ESTATE = at(20, -10)

// Camera views. target: what it looks at; yaw: degrees round from the south;
// pitch: degrees down; dist: units from the target; hfov: horizontal field of
// view (vertical follows from the aspect, within vmin..vmax); reveal: 0 is the
// vignette, 1 the whole world.
export const VIEWS = {
  rest: { target: at(3, 2, 12), yaw: -12, pitch: 10.5, dist: 1.6, hfov: CARD_HFOV, vmin: 0, vmax: 179, reveal: 1 },
  hover: { target: at(3, 2, 10), yaw: -16, pitch: 10, dist: 1.5, hfov: CARD_HFOV, vmin: 0, vmax: 179, reveal: 1 },
  focus: { target: at(3, 2, 12), yaw: -12, pitch: 10.5, dist: 1.6, hfov: 52, vmin: 32, vmax: 60, reveal: 1 },
  dive: { target: at(0, -3, 4), yaw: -4, pitch: 6, dist: 0.16, hfov: 62, vmin: 34, vmax: 64, reveal: 1 },
}
const KEYS = ['yaw', 'pitch', 'dist', 'hfov', 'vmin', 'vmax', 'reveal']

// The vignette: an ellipse round the estate (units), soft at its edge
const VIG = { rx: 1.45, rz: 1.1, soft: 0.36 }

// A clear Languedoc summer sky: deep blue overhead, pale at the horizon, and a
// blue-grey haze a shade darker than it, so far ridges stand out as silhouettes
const SKY = { zenith: '#6c9ddb', glow: '#d9e4ee', haze: '#cbd8e4', fog: '#b8c8d7' }
const FOG_DENSITY = 0.0085

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeIn = (t) => t * t * t

const MAPS = {
  BakeTerrain: 'terrain',
  BakeBuild: 'build',
  BakeVillage: 'village',
  BakeWays: 'ways',
  BakePlants: 'plants',
  BakeFarPlants: 'farplants',
}

let assets = null // loaded once, shared by every mount

function loadAssets() {
  if (assets) return assets
  // Touch devices get the half-size textures: a quarter of the memory
  const small = !window.matchMedia('(hover: hover)').matches && navigator.maxTouchPoints > 0
  const draco = new DRACOLoader().setDecoderPath('/draco/')
  const gltf = new GLTFLoader().setDRACOLoader(draco)
  const tex = new THREE.TextureLoader()
  const texture = (name) =>
    tex.loadAsync(`${DIR}/${name}${small ? '-2k' : ''}.webp`).then((t) => {
      t.flipY = false
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      return t
    })
  const names = Object.values(MAPS)
  assets = Promise.all([gltf.loadAsync(`${DIR}/chateau.glb`), ...names.map(texture)])
    .then(([g, ...ts]) => {
      draco.dispose()
      const maps = {}
      names.forEach((n, i) => { maps[n] = ts[i] })
      return { scene: g.scene, maps }
    })
    .catch((e) => {
      assets = null
      throw e
    })
  return assets
}

// Fade every surface by its distance from the estate: the vignette's soft edge
function withFade(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nuniform vec2 uCentre;\nuniform vec2 uRadius;\nuniform float uSoft;\nuniform vec2 uRes;\nuniform float uEdge;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float e = length((vWorldPos.xz - uCentre) / uRadius);
        float fade = 1.0 - smoothstep(1.0 - uSoft, 1.0, e);
        // in the card, the frame's own edges are soft too, whatever the screen's shape
        vec2 q = gl_FragCoord.xy / uRes;
        vec2 m = vec2(0.16, 0.16 * uRes.x / uRes.y) * 0.85;
        float edge = smoothstep(0.0, m.x, q.x) * smoothstep(0.0, m.x, 1.0 - q.x) * smoothstep(0.0, m.y, q.y) * smoothstep(0.0, m.y, 1.0 - q.y);
        fade *= mix(1.0, edge, uEdge);
        #ifdef USE_FOG
          // aerial perspective: past the estate everything, buildings and trees as
          // much as the land, pales steadily into the haze (the fog alone leaves
          // the middle distance too crisp)
          float air = (1.0 - exp(-max(0.0, vFogDepth - 4.0) / 90.0)) * (1.0 - uEdge);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, air * 0.6);
        #endif
        gl_FragColor = vec4(gl_FragColor.rgb * fade, fade);`
      )
  }
  return material
}

function skyMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(SKY.zenith) },
      uGlow: { value: new THREE.Color(SKY.glow) },
      uHaze: { value: new THREE.Color(SKY.haze) },
      uSun: { value: sunDir },
      uAlpha: { value: 0 },
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 uZenith; uniform vec3 uGlow; uniform vec3 uHaze; uniform vec3 uSun; uniform float uAlpha;
      void main() {
        float h = vDir.y;
        // haze at the horizon, a warm band above it, deepening to blue overhead
        vec3 c = mix(uHaze, uGlow, smoothstep(-0.01, 0.025, h));
        c = mix(c, uZenith, smoothstep(0.02, 0.4, pow(max(h, 0.0), 0.8)));
        float s = max(0.0, dot(normalize(vDir), normalize(uSun)));
        c += vec3(1.0, 0.82, 0.6) * pow(s, 24.0) * 0.25 + vec3(1.0, 0.9, 0.75) * pow(s, 4.0) * 0.08;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * uAlpha, uAlpha);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  })
}

// Where the wind turbines stand (Blender metres: x east, y north)
const TURBINES = [[-260, 8200], [120, 8400], [480, 8150], [820, 8450], [1160, 8250], [-5200, 9800], [-4700, 10100], [-4300, 9750], [6400, 11800], [6900, 12100]]

// A wind turbine in metres: tower, nacelle and a three-bladed rotor facing south
function makeTurbine(mat) {
  const g = new THREE.Group()
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 90, 8), mat)
  tower.position.y = 45
  g.add(tower)
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 9), mat)
  nacelle.position.set(0, 91, -1.5)
  g.add(nacelle)
  const rotor = new THREE.Group()
  rotor.position.set(0, 91, 3.4)
  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), mat)
  rotor.add(hub)
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.4, 44, 0.6), mat)
    blade.geometry.translate(0, 22, 0)
    blade.rotation.z = (i / 3) * Math.PI * 2
    rotor.add(blade)
  }
  g.add(rotor)
  g.userData.rotor = rotor
  return g
}

function makeBird(uniforms) {
  const geo = new THREE.BufferGeometry()
  // two wings meeting at the body; the outer vertices flap
  const v = new Float32Array([0, 0, 0.4, -1.2, 0, -0.2, 0, 0, -0.4, 0, 0, 0.4, 1.2, 0, -0.2, 0, 0, -0.4])
  geo.setAttribute('position', new THREE.BufferAttribute(v, 3))
  return new THREE.Mesh(geo, withFade(new THREE.MeshBasicMaterial({ color: 0x3b3430, side: THREE.DoubleSide }), uniforms))
}

function makeCloud(rng, mat) {
  const g = new THREE.Group()
  const n = 4 + Math.floor(rng() * 4)
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat)
    const r = 0.28 + rng() * 0.26
    s.scale.set(r * 1.3, r * 0.85, r)
    s.position.set((i - n / 2) * 0.34 + rng() * 0.15, rng() * 0.12 + (i % 2) * 0.1, rng() * 0.25)
    g.add(s)
  }
  return g
}

export function createChateau(canvas, { onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setClearColor(0x000000, 0)

  const fade = {
    uCentre: { value: new THREE.Vector2(ESTATE.x, ESTATE.z) },
    uRadius: { value: new THREE.Vector2(VIG.rx, VIG.rz) },
    uSoft: { value: VIG.soft },
    uRes: { value: new THREE.Vector2(1, 1) },
    uEdge: { value: 1 },
  }
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(new THREE.Color(SKY.fog), FOG_DENSITY)
  const camera = new THREE.PerspectiveCamera(30, ASPECT, 0.02, 900)
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xc9cfc0, 1.7))
  const sunDir = new THREE.Vector3(-0.56, 0.485, 0.67).normalize()
  const sunLight = new THREE.DirectionalLight(0xffe0b8, 1.2)
  sunLight.position.copy(sunDir)
  scene.add(sunLight)

  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), skyMaterial(sunDir))
  sky.renderOrder = -1
  sky.frustumCulled = false
  scene.add(sky)

  let ready = false
  const solid = [] // meshes to test for the château under the pointer
  const birds = []
  const clouds = []
  const turbines = []
  let living = 0 // how visible birds and clouds are, 0..1

  // Camera state, eased between views
  const cur = { ...VIEWS.rest, target: VIEWS.rest.target.clone() }
  let tween = null
  const nudge = { x: 0, y: 0, tx: 0, ty: 0 }
  let aspect = ASPECT

  loadAssets().then(({ scene: model, maps }) => {
    const m = model.clone(true)
    m.traverse((o) => {
      if (!o.isMesh) return
      const key = MAPS[o.name] || MAPS[o.parent?.name] // no map: lit by vertex colour
      const mat = key
        ? new THREE.MeshBasicMaterial({ map: maps[key] })
        : new THREE.MeshBasicMaterial({ vertexColors: true, color: o.name === 'BakeVines' ? new THREE.Color(1.25, 1.25, 1.2) : 0xffffff })
      o.material = withFade(mat, fade)
      if (key === 'build') solid.push(o)
    })
    m.scale.setScalar(S) // the GLB is in metres
    scene.add(m)
    m.updateMatrixWorld(true)

    // Swallows over the house
    for (let i = 0; i < 7; i++) {
      const b = makeBird(fade)
      b.scale.setScalar(S)
      b.userData = { r: 0.25 + (i % 3) * 0.12, h: 0.32 + (i % 2) * 0.06, speed: 0.22 + i * 0.03, phase: i * 1.1, cx: -0.1 + (i % 2) * 0.35, cz: -0.25 }
      scene.add(b)
      birds.push(b)
    }
    // Fair-weather clouds over the hills
    const cmat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xf4f7fb, emissiveIntensity: 0.55 })
    let seed = 7
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 5; i++) {
      const c = makeCloud(rng, cmat)
      c.userData = { x: -40 + i * 17 + rng() * 6, y: 9 + rng() * 4, z: -45 - rng() * 50, speed: 0.03 + rng() * 0.03 }
      c.scale.set(1.8 + rng() * 1.2, 1.1 + rng() * 0.4, 1.5 + rng() * 0.8)
      scene.add(c)
      clouds.push(c)
    }
    // A wind farm out on the plain, as from the terrace, set on the ground below
    const ground = []
    m.traverse((o) => { if (o.isMesh && (o.name === 'BakeFar' || o.name === 'BakeTerrain')) ground.push(o) })
    const tmat = withFade(new THREE.MeshBasicMaterial({ color: 0xf6f7f8 }), fade)
    const down = new THREE.Raycaster()
    for (const [bx, by] of TURBINES) {
      down.set(new THREE.Vector3(bx * S, 50, -by * S), new THREE.Vector3(0, -1, 0))
      const hit = down.intersectObjects(ground, false)[0]
      if (!hit) continue
      const t = makeTurbine(tmat)
      t.position.copy(hit.point)
      t.scale.setScalar(S)
      t.userData.spin = 0.9 + ((bx * 7 + by * 13) % 5) * 0.08
      t.userData.rotor.rotation.z = (bx + by) % 6.28
      scene.add(t)
      turbines.push(t)
    }
    setLiving(0)
    ready = true
    draw()
    onReady?.()
  })

  function setLiving(k) {
    living = k
    for (const b of birds) b.visible = k > 0.01
    for (const c of clouds) c.visible = k > 0.01
  }

  function setReveal(r) {
    // the vignette's edge runs out past the horizon; the sky fills in behind
    const k = 1 + 600 * Math.pow(r, 3) // fully open, past the furthest land
    fade.uRadius.value.set(VIG.rx * k, VIG.rz * k)
    fade.uEdge.value = 1 - THREE.MathUtils.smoothstep(r, 0, 0.45)
    sky.material.uniforms.uAlpha.value = THREE.MathUtils.smoothstep(r, 0.35, 0.95)
  }

  function placeCamera() {
    const v = cur
    const yaw = THREE.MathUtils.degToRad(v.yaw + nudge.x)
    const pitch = THREE.MathUtils.degToRad(Math.max(2, Math.min(70, v.pitch + nudge.y)))
    const t = v.target
    camera.position.set(
      t.x + v.dist * Math.cos(pitch) * Math.sin(yaw),
      t.y + v.dist * Math.sin(pitch),
      t.z + v.dist * Math.cos(pitch) * Math.cos(yaw)
    )
    // horizontal field of view held, so the width frames the same at any shape
    const h = THREE.MathUtils.degToRad(v.hfov)
    const vf = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / aspect))
    camera.fov = Math.max(v.vmin, Math.min(v.vmax, vf))
    camera.aspect = aspect
    camera.near = Math.max(0.004, v.dist * 0.02)
    camera.far = 900
    camera.updateProjectionMatrix()
    camera.lookAt(t)
    camera.updateMatrixWorld()
    sky.position.copy(camera.position)
    setReveal(v.reveal)
  }

  function draw() {
    if (!ready) return
    placeCamera()
    renderer.render(scene, camera)
  }

  // ---- the frame loop runs only while something moves
  let frame = 0
  let last = 0
  let alive = false // up and moving: idle motion runs
  const t0 = performance.now()
  function tick(now) {
    frame = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
    last = now
    let moving = alive
    if (tween) {
      const t = Math.min(1, (now - tween.start) / tween.duration)
      const k = tween.easing(t)
      for (const key of KEYS) cur[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * k
      cur.target.lerpVectors(tween.from.target, tween.to.target, k)
      if (tween.living != null) setLiving(tween.fromLiving + (tween.living - tween.fromLiving) * k)
      if (t >= 1) {
        const done = tween.resolve
        tween = null
        done()
      } else moving = true
    }
    const kk = 1 - Math.exp(-dt * 4)
    nudge.x += (nudge.tx - nudge.x) * kk
    nudge.y += (nudge.ty - nudge.y) * kk
    if (Math.abs(nudge.tx - nudge.x) + Math.abs(nudge.ty - nudge.y) > 0.02) moving = true
    if (living > 0.01) {
      const s = (now - t0) / 1000
      for (const b of birds) {
        const u = b.userData
        const a = s * u.speed + u.phase
        b.position.set(ESTATE.x + u.cx + Math.cos(a) * u.r, u.h + Math.sin(a * 2) * 0.02, ESTATE.z + u.cz + Math.sin(a) * u.r * 0.6)
        b.rotation.y = -a
        const flap = Math.sin(s * 9 + u.phase * 3) * 0.6
        const p = b.geometry.attributes.position
        p.setY(1, flap)
        p.setY(4, flap)
        p.needsUpdate = true
      }
      for (const t of turbines) t.userData.rotor.rotation.z = t.userData.spin * s + t.position.x * 40
      for (const c of clouds) {
        const u = c.userData
        const x = ((u.x + s * u.speed + 50) % 100) - 50
        c.position.set(x, u.y, u.z)
      }
    }
    draw()
    if (moving || tween) frame = requestAnimationFrame(tick)
    else last = 0
  }
  function kick() {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  let curName = 'rest'
  function view(name, duration = 700, { easing = ease, living: liv } = {}) {
    const to = VIEWS[name]
    curName = name
    if (tween) tween.resolve()
    if (!duration) {
      for (const key of KEYS) cur[key] = to[key]
      cur.target.copy(to.target)
      tween = null
      if (liv != null) setLiving(liv)
      draw()
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      tween = { from: { ...cur, target: cur.target.clone() }, to, start: performance.now(), duration, easing, resolve, living: liv, fromLiving: living }
      kick()
    })
  }

  const ray = new THREE.Raycaster()
  return {
    views: VIEWS, // for tuning in development
    get ready() { return ready },
    // Size the drawing buffer: css size of the canvas element and pixels per css px
    resize(w, h, pixelRatio) {
      aspect = w / h
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(w, h, false)
      renderer.getDrawingBufferSize(fade.uRes.value)
      draw()
    },
    view,
    dive: (duration) => view('dive', duration, { easing: easeIn, living: 0 }),
    // Idle motion (birds, clouds, easing pointer) on or off
    setAlive(on) {
      alive = on
      if (on) kick()
    },
    // Pointer as -1..1 across the area that steers; range in degrees
    point(nx, ny, range = 14) {
      nudge.tx = nx * range
      nudge.ty = -ny * range * 0.35
      kick()
    },
    settle(immediate) {
      nudge.tx = nudge.ty = 0
      if (immediate) { nudge.x = nudge.y = 0; draw() } else kick()
    },
    // Is the château (or its courtyard) under this point of the canvas, -1..1?
    hitsChateau(nx, ny) {
      if (!ready) return false
      ray.setFromCamera(new THREE.Vector2(nx, -ny), camera)
      const hit = ray.intersectObjects(solid, false)[0]
      if (!hit) return false
      const x = hit.point.x / S
      const y = -hit.point.z / S
      return x > -30 && x < 30 && y > -35 && y < 24
    },
    draw,
    // Frame the card's views for the part of the canvas the card shows: cw, its
    // width as a fraction of the canvas's, and ac, its width : height. The card
    // then shows just what its still does, as that still covers the same box.
    frameCard(cw, ac) {
      const t = Math.tan(THREE.MathUtils.degToRad(CARD_HFOV) / 2) * Math.min(1, ac / ASPECT)
      const h = THREE.MathUtils.radToDeg(2 * Math.atan(t / cw))
      VIEWS.rest.hfov = VIEWS.hover.hfov = h
      if (!tween && (curName === 'rest' || curName === 'hover')) { cur.hfov = h; draw() }
    },
    // The rest view at any size, for making the card's still image
    snapshot(w) {
      const size = renderer.getSize(new THREE.Vector2())
      const pr = renderer.getPixelRatio()
      const keepAspect = aspect
      const keep = { ...cur, target: cur.target.clone() }
      for (const key of KEYS) cur[key] = VIEWS.rest[key]
      cur.hfov = CARD_HFOV
      cur.target.copy(VIEWS.rest.target)
      const n = { x: nudge.x, y: nudge.y }
      nudge.x = nudge.y = 0
      const was = living
      setLiving(0)
      aspect = ASPECT
      renderer.setPixelRatio(1)
      renderer.setSize(w, Math.round(w / ASPECT), false)
      renderer.getDrawingBufferSize(fade.uRes.value)
      draw()
      const url = renderer.domElement.toDataURL('image/png')
      Object.assign(cur, keep)
      Object.assign(nudge, n)
      setLiving(was)
      aspect = keepAspect
      renderer.setPixelRatio(pr)
      renderer.setSize(size.x, size.y, false)
      renderer.getDrawingBufferSize(fade.uRes.value)
      draw()
      return url
    },
    dispose() {
      cancelAnimationFrame(frame)
      renderer.dispose()
    },
  }
}
