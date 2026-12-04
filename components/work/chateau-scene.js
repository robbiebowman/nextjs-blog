/*
 * The Château de Paraza miniature, drawn with three.js.
 *
 * The model was built and lit in Blender, with all its lighting baked into
 * three textures (ground, buildings, plants), so here it is drawn unlit: what
 * you see is the Cycles render, from any angle. Only small living touches are
 * added live: birds wheeling over the vineyards and a few cotton-wool clouds.
 *
 * The camera moves between named views (rest, hover, focus, dive), and the
 * mouse nudges it round the model.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

const DIR = '/models/chateau'
export const ASPECT = 1.5 // the canvas's width : height

// Camera views: yaw (degrees round from the front), pitch (degrees above the
// horizon), fit (how much of the frame the model fills, 0 to aim freely
// instead), zoom and aim (for free aiming)
export const VIEWS = {
  rest: { yaw: -16, pitch: 34, fit: 0.88, zoom: 1, lift: 0 },
  hover: { yaw: -24, pitch: 31, fit: 0.88, zoom: 1, lift: 0 },
  focus: { yaw: -20, pitch: 30, fit: 0.92, zoom: 1, lift: 0 },
  dive: { yaw: -2, pitch: 16, fit: 0, zoom: 7.5, lift: 0.02, aim: [0.0, 0.05, 0.06] },
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeIn = (t) => t * t * t

let assets = null // loaded once, shared by every mount

function loadAssets() {
  if (assets) return assets
  const draco = new DRACOLoader().setDecoderPath('/draco/')
  const gltf = new GLTFLoader().setDRACOLoader(draco)
  const tex = new THREE.TextureLoader()
  const texture = (name) =>
    tex.loadAsync(`${DIR}/${name}.webp`).then((t) => {
      t.flipY = false
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      return t
    })
  assets = Promise.all([gltf.loadAsync(`${DIR}/chateau.glb`), texture('terrain'), texture('build'), texture('plants')])
    .then(([g, terrain, build, plants]) => {
      draco.dispose()
      return { scene: g.scene, maps: { BakeTerrain: terrain, BakeBuild: build, BakePlants: plants } }
    })
    .catch((e) => {
      assets = null
      throw e
    })
  return assets
}

// A soft round shadow under the plinth
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128)
  r.addColorStop(0, 'rgba(40,30,20,0.55)')
  r.addColorStop(0.55, 'rgba(40,30,20,0.25)')
  r.addColorStop(1, 'rgba(40,30,20,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeBird() {
  const geo = new THREE.BufferGeometry()
  // two wings meeting at the body; the outer vertices flap
  const v = new Float32Array([0, 0, 0.004, -0.012, 0, -0.002, 0, 0, -0.004, 0, 0, 0.004, 0.012, 0, -0.002, 0, 0, -0.004])
  geo.setAttribute('position', new THREE.BufferAttribute(v, 3))
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3b3430, side: THREE.DoubleSide }))
  return m
}

function makeCloud(rng) {
  const g = new THREE.Group()
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffe9d2, emissiveIntensity: 0.55 })
  const n = 4 + Math.floor(rng() * 3)
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat)
    const r = 0.018 + rng() * 0.014
    s.scale.set(r * 1.25, r, r)
    s.position.set((i - n / 2) * 0.02 + rng() * 0.01, rng() * 0.01 + (i % 2) * 0.006, rng() * 0.015)
    g.add(s)
  }
  return g
}

export function createChateau(canvas, { onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(28, ASPECT, 0.01, 50)
  const world = new THREE.Group()
  scene.add(world)
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xb7c7a0, 1.6))
  const sun = new THREE.DirectionalLight(0xffe0b8, 1.4)
  sun.position.set(-1, 2, 1.5)
  scene.add(sun)

  let radius = 1
  let center = new THREE.Vector3()
  let hull = [] // points sampled over the model, for fitting it in frame
  let ready = false
  const birds = []
  const clouds = []
  let living = 0 // how visible birds and clouds are, 0..1

  // Camera state, eased between views
  const cur = { ...VIEWS.rest, aim: [0, 0, 0] }
  let tween = null
  const nudge = { x: 0, y: 0, tx: 0, ty: 0 }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
  )
  shadow.rotation.x = -Math.PI / 2
  world.add(shadow)

  loadAssets().then(({ scene: model, maps }) => {
    const m = model.clone(true)
    m.traverse((o) => {
      if (!o.isMesh) return
      const map = maps[o.name] || maps[o.parent?.name]
      o.material = new THREE.MeshBasicMaterial({ map })
    })
    // Blender metres to model units: the whole base is about 1.45 wide
    m.scale.setScalar(0.01)
    world.add(m)
    const box = new THREE.Box3().setFromObject(m)
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    center = new THREE.Vector3(sphere.center.x, box.min.y + (box.max.y - box.min.y) * 0.2, sphere.center.z)
    radius = sphere.radius
    shadow.position.set(0, box.min.y - 0.002, 0.01)
    shadow.scale.set((box.max.x - box.min.x) * 1.12, (box.max.z - box.min.z) * 1.2, 1)
    m.updateMatrixWorld(true)
    m.traverse((o) => {
      if (!o.isMesh) return
      const pos = o.geometry.attributes.position
      const step = Math.max(1, Math.floor(pos.count / 700))
      for (let i = 0; i < pos.count; i += step) hull.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld))
    })

    // Birds wheel above the vineyards behind the house
    for (let i = 0; i < 6; i++) {
      const b = makeBird()
      b.userData = { r: 0.12 + (i % 3) * 0.05, h: 0.28 + (i % 2) * 0.05, speed: 0.22 + i * 0.03, phase: i * 1.1, cx: -0.1 + (i % 2) * 0.25, cz: -0.22 }
      world.add(b)
      birds.push(b)
    }
    let seed = 7
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 3; i++) {
      const c = makeCloud(rng)
      c.userData = { x: -0.5 + i * 0.45, y: 0.2 + (i % 2) * 0.03, z: -0.42 + i * 0.1, speed: 0.01 + i * 0.003 }
      world.add(c)
      clouds.push(c)
    }
    setLiving(0)
    ready = true
    draw()
    onReady?.()
  })

  function setLiving(k) {
    living = k
    for (const b of birds) b.visible = k > 0.01
    for (const c of clouds) {
      c.visible = k > 0.01
      c.scale.setScalar(Math.max(0.001, k))
    }
  }

  const ndc = new THREE.Vector3()
  function setCamera(target, dist, yaw, pitch) {
    camera.position.set(
      target.x + dist * Math.cos(pitch) * Math.sin(yaw),
      target.y + dist * Math.sin(pitch),
      target.z + dist * Math.cos(pitch) * Math.cos(yaw)
    )
    camera.near = dist * 0.05
    camera.far = dist + radius * 4
    camera.updateProjectionMatrix()
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }

  // The model's extent on screen, in normalised device coordinates
  function extent() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of hull) {
      ndc.copy(p).project(camera)
      if (ndc.x < x0) x0 = ndc.x
      if (ndc.x > x1) x1 = ndc.x
      if (ndc.y < y0) y0 = ndc.y
      if (ndc.y > y1) y1 = ndc.y
    }
    return { x0, x1, y0, y1 }
  }

  function placeCamera() {
    const v = cur
    const yaw = THREE.MathUtils.degToRad(v.yaw + nudge.x)
    const pitch = THREE.MathUtils.degToRad(Math.max(6, Math.min(70, v.pitch + nudge.y)))
    const base = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.8
    const target = center.clone().add(new THREE.Vector3(v.aim[0], v.aim[1] + v.lift, v.aim[2]))
    // Free aim: distance from zoom
    const free = base / v.zoom
    let dist = free
    let shift = [0, 0]
    // Fitted: move in or out until the model fills the frame, then shift the
    // lens so it sits in the middle
    const w = Math.min(1, v.fit / 0.9)
    if (w > 0 && hull.length) {
      let d = base
      for (let i = 0; i < 3; i++) {
        setCamera(target, d, yaw, pitch)
        const e = extent()
        const k = Math.max((e.x1 - e.x0) / 2, (e.y1 - e.y0) / 2) / (v.fit || 0.96)
        d *= k
      }
      setCamera(target, d, yaw, pitch)
      const e = extent()
      shift = [(e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2]
      dist = free + (d - free) * w
      shift = [shift[0] * w, shift[1] * w]
    }
    setCamera(target, dist, yaw, pitch)
    if (shift[0] || shift[1]) {
      camera.projectionMatrix.elements[8] += shift[0]
      camera.projectionMatrix.elements[9] += shift[1]
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
  }

  function draw() {
    if (!ready) return
    placeCamera()
    renderer.render(scene, camera)
  }

  // ---- the frame loop runs only while something moves
  let frame = 0
  let last = 0
  let alive = false // the model is up: idle motion runs
  const t0 = performance.now()
  function tick(now) {
    frame = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
    last = now
    let moving = alive
    if (tween) {
      const t = Math.min(1, (now - tween.start) / tween.duration)
      const k = tween.easing(t)
      for (const key of ['yaw', 'pitch', 'zoom', 'lift', 'fit']) cur[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * k
      cur.aim = tween.from.aim.map((a, i) => a + ((tween.to.aim || [0, 0, 0])[i] - a) * k)
      if (tween.living != null) setLiving(tween.fromLiving + (tween.living - tween.fromLiving) * k)
      if (t >= 1) {
        const done = tween.resolve
        tween = null
        done()
      } else moving = true
    }
    const kk = 1 - Math.exp(-dt * 6)
    nudge.x += (nudge.tx - nudge.x) * kk
    nudge.y += (nudge.ty - nudge.y) * kk
    if (Math.abs(nudge.tx - nudge.x) + Math.abs(nudge.ty - nudge.y) > 0.02) moving = true
    if (living > 0.01) {
      const s = (now - t0) / 1000
      for (const b of birds) {
        const u = b.userData
        const a = s * u.speed + u.phase
        b.position.set(center.x + u.cx + Math.cos(a) * u.r, center.y + u.h + Math.sin(a * 2) * 0.01, center.z + u.cz + Math.sin(a) * u.r * 0.6)
        b.rotation.y = -a
        const flap = Math.sin(s * 9 + u.phase * 3) * 0.006
        const p = b.geometry.attributes.position
        p.setY(1, flap)
        p.setY(4, flap)
        p.needsUpdate = true
      }
      for (const c of clouds) {
        const u = c.userData
        const x = ((u.x + s * u.speed + 0.8) % 1.6) - 0.8
        c.position.set(center.x + x, center.y + u.y, center.z + u.z)
      }
    }
    draw()
    if (moving || tween) frame = requestAnimationFrame(tick)
    else last = 0
  }
  function kick() {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  function view(name, duration = 700, { easing = ease, living: liv } = {}) {
    const to = { aim: [0, 0, 0], ...VIEWS[name] }
    if (tween) tween.resolve()
    if (!duration) {
      Object.assign(cur, to)
      tween = null
      if (liv != null) setLiving(liv)
      draw()
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      tween = { from: { ...cur, aim: [...cur.aim] }, to, start: performance.now(), duration, easing, resolve, living: liv, fromLiving: living }
      kick()
    })
  }

  return {
    get ready() { return ready },
    // Size the drawing buffer: css size of the canvas element and pixels per css px
    resize(w, h, pixelRatio) {
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(w, h, false)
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
      nudge.ty = -ny * range * 0.45
      kick()
    },
    settle(immediate) {
      nudge.tx = nudge.ty = 0
      if (immediate) { nudge.x = nudge.y = 0; draw() } else kick()
    },
    draw,
    // The rest view at any size, for making the card's still image
    snapshot(w) {
      const size = renderer.getSize(new THREE.Vector2())
      const pr = renderer.getPixelRatio()
      const keep = { ...cur, aim: [...cur.aim] }
      Object.assign(cur, VIEWS.rest, { aim: [0, 0, 0] })
      const n = { x: nudge.x, y: nudge.y }
      nudge.x = nudge.y = 0
      const was = living
      setLiving(0)
      renderer.setPixelRatio(1)
      renderer.setSize(w, Math.round(w / ASPECT), false)
      draw()
      const url = renderer.domElement.toDataURL('image/png')
      Object.assign(cur, keep)
      Object.assign(nudge, n)
      setLiving(was)
      renderer.setPixelRatio(pr)
      renderer.setSize(size.x, size.y, false)
      draw()
      return url
    },
    dispose() {
      cancelAnimationFrame(frame)
      renderer.dispose()
    },
  }
}
