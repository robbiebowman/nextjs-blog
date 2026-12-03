import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import styles from './psycle.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, animateTo, s3, sleep, useShowcase } from './showcase'

/*
 * Psycle Counter card.
 *   Hover:        a pallet appears and sixteen boxes drop onto it, layer by layer.
 *   First click:  the pallet comes to the middle of the screen and twirls while
 *                 a scan sweeps down the stack; each face it can see gets a
 *                 coloured mask and label, as SAM3 does in the app, and the
 *                 count adds up as it goes.
 *   Second click: the pallet rushes the camera and we go to the repo.
 * Moving the mouse turns the pallet while it is out.
 * Everything is sized in units of --b, one box's width.
 */

// The stack, in box units: 2 across (x), 3 deep (z), 3 high (y). y points down.
const BOX = { w: 0.97, h: 0.7, d: 0.87 }
const DECK_TOP = 0.93 // y of the pallet's top surface
const LAYER_H = 0.72
const ACROSS = [-0.5, 0.5]
const DEEP = [-0.9, 0, 0.9] // back to front

// Layers from the bottom: L3 and L2 are full, L1 on top is two deep at the front
const LAYERS = [
  { name: 'L3', rows: [0, 1, 2] },
  { name: 'L2', rows: [0, 1, 2] },
  { name: 'L1', rows: [1, 2] },
]

const COLORS = { c1: '#3b82f6', c2: '#e255c4', side: '#22c55e' }

// Mask ids the way a segmenter hands them out: in no particular order
const IDS = [9, 1, 12, 7, 13, 4, 2, 10, 6, 3, 8, 14, 11, 5]

function buildStack() {
  const boxes = []
  let id = 0
  LAYERS.forEach((layer, li) => {
    const y = DECK_TOP - BOX.h / 2 - 0.01 - li * LAYER_H
    layer.rows.forEach((zi) => {
      ACROSS.forEach((x, xi) => {
        const masks = {}
        // What the camera sees: the front row's fronts and the right column's sides
        if (zi === 2) masks.front = { color: xi === 0 ? COLORS.c1 : COLORS.c2, label: `${layer.name}/C${xi + 1}` }
        if (xi === 1) masks.right = { color: COLORS.side, label: `${layer.name}/C${5 - zi}` }
        Object.values(masks).forEach((m) => { m.id = IDS[id++ % IDS.length] })
        boxes.push({ key: `${li}-${zi}-${xi}`, layer: li, x, y, z: DEEP[zi], masks })
      })
    })
  })
  return boxes
}

const STACK = buildStack()
const LAYER_COUNTS = LAYERS.map((l) => l.rows.length * ACROSS.length) // bottom up
// When each box starts to drop on hover: a layer at a time, its boxes close behind each other
const DROP_DELAY = (() => {
  const seen = {}
  return STACK.map((b) => {
    seen[b.layer] = (seen[b.layer] || 0) + 1
    return 40 + b.layer * 170 + (seen[b.layer] - 1) * 28
  })
})()

const u = (n) => `calc(var(--b) * ${n})`

// A box of the given size in box units, centred on (x, y, z)
function Cuboid({ w, h, d, x = 0, y = 0, z = 0, className, faceClass, render, innerRef, data }) {
  const faces = [
    ['front', w, h, `translateZ(${u(d / 2)})`],
    ['back', w, h, `rotateY(180deg) translateZ(${u(d / 2)})`],
    ['right', d, h, `rotateY(90deg) translateZ(${u(w / 2)})`],
    ['left', d, h, `rotateY(-90deg) translateZ(${u(w / 2)})`],
    ['top', w, d, `rotateX(90deg) translateZ(${u(h / 2)})`],
  ]
  return (
    <div className={styles.at} style={{ transform: `translate3d(${u(x)}, ${u(y)}, ${u(z)})` }}>
      <div ref={innerRef} className={className} {...data}>
        {faces.map(([name, fw, fh, t]) => (
          <div
            key={name}
            className={faceClass}
            data-face={name}
            style={{ width: u(fw), height: u(fh), left: u(-fw / 2), top: u(-fh / 2), transform: t }}
          >
            {render?.(name)}
          </div>
        ))}
      </div>
    </div>
  )
}

function Pallet() {
  const wood = { className: styles.board, faceClass: styles.wood }
  return (
    <>
      {[-1.18, -0.59, 0, 0.59, 1.18].map((z) => (
        <Cuboid key={`d${z}`} {...wood} w={2.1} h={0.07} d={0.42} y={DECK_TOP + 0.035} z={z} />
      ))}
      {[-0.97, 0, 0.97].map((x) => (
        <Cuboid key={`s${x}`} {...wood} w={0.16} h={0.16} d={2.85} x={x} y={DECK_TOP + 0.15} />
      ))}
      {[-1.27, 0, 1.27].map((z) => (
        <Cuboid key={`b${z}`} {...wood} w={2.1} h={0.07} d={0.3} y={DECK_TOP + 0.265} z={z} />
      ))}
    </>
  )
}

export default function PsycleVisual({ project, launchRef, priority }) {
  const imgRef = useRef(null)
  const appearRef = useRef(null)
  const spinRef = useRef(null)
  const scanRef = useRef(null)
  const tiltRef = useRef(null)
  const launchBgRef = useRef(null)
  const [launch, setLaunch] = useState(false)
  const boxRefs = useRef([])
  const stacked = useRef(false)
  const run = useRef(0)
  const [hud, setHud] = useState({ show: false, faces: 0, estimate: 0, layers: 0, status: '' })

  const anchor = () => {
    const r = sc.panelRef.current.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.52 }
  }

  // Boxes drop in from above, bottom layer first, back to front
  const stack = () => {
    stacked.current = true
    // Opacity would flatten the 3D, so everything appears by scaling
    appearRef.current.getAnimations().forEach((a) => a.cancel())
    appearRef.current.animate([{ transform: 'scale3d(0.6, 0.6, 0.6)' }, { transform: 'scale3d(1, 1, 1)' }], {
      duration: 420, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'forwards',
    })
    boxRefs.current.forEach((el, i) => {
      el.getAnimations().forEach((a) => a.cancel())
      el.animate(
        [
          { transform: `translateY(${u(-3.2)}) scale3d(0.01, 0.01, 0.01)` },
          { transform: `translateY(${u(-3)}) scale3d(1, 1, 1)`, offset: 0.12 },
          { transform: `translateY(${u(0.04)}) scale3d(1, 1, 1)`, offset: 0.78 },
          { transform: 'translateY(0) scale3d(1, 1, 1)' },
        ],
        { duration: 420, delay: DROP_DELAY[i], easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'both' }
      )
    })
  }

  const unstack = () => {
    stacked.current = false
    const n = boxRefs.current.length
    boxRefs.current.forEach((el, i) => {
      el.getAnimations().forEach((a) => a.cancel())
      el.animate([{ transform: 'translateY(0) scale3d(1, 1, 1)' }, { transform: `translateY(${u(-2.5)}) scale3d(0.01, 0.01, 0.01)` }], {
        duration: 240, delay: (n - 1 - i) * 10, easing: 'ease-in', fill: 'both',
      })
    })
    appearRef.current.animate([{ transform: 'scale3d(1, 1, 1)' }, { transform: 'scale3d(0.01, 0.01, 0.01)' }], {
      duration: 220, delay: 180, easing: 'ease-in', fill: 'forwards',
    })
  }

  const clearMasks = () => {
    sc.stageRef.current?.querySelectorAll('[data-lit]').forEach((m) => delete m.dataset.lit)
  }

  // Twirl, scan and count all at once: each layer lights up as the scan passes it
  const analyse = async () => {
    const me = ++run.current
    const alive = () => run.current === me
    clearMasks()
    setHud({ show: true, faces: 0, estimate: 0, layers: 0, status: 'Segmenting faces' })
    spinRef.current.getAnimations().forEach((a) => a.cancel())
    spinRef.current.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' }], {
      duration: 1500, easing: 'cubic-bezier(0.5, 0, 0.25, 1)',
    })
    const top = DECK_TOP - LAYERS.length * LAYER_H - 0.15
    const scan = scanRef.current.animate(
      [
        { transform: `translateY(${u(top)}) rotateX(90deg)`, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, offset: 0.88 },
        { transform: `translateY(${u(DECK_TOP)}) rotateX(90deg)`, opacity: 0 },
      ],
      { duration: 1200, easing: 'linear', fill: 'forwards' }
    )

    let faces = 0
    let estimate = 0
    const counting = []
    for (let li = LAYERS.length - 1; li >= 0; li--) {
      await sleep(li === LAYERS.length - 1 ? 180 : 300)
      if (!alive()) return
      sc.stageRef.current.querySelectorAll(`[data-mask-layer="${li}"]`).forEach((m, k) => {
        setTimeout(() => {
          if (!alive()) return
          m.dataset.lit = ''
          faces += 1
          setHud((h) => ({ ...h, faces }))
        }, k * 30)
      })
      // The layer's boxes tick onto the estimate while the scan moves on
      const from = estimate
      estimate += LAYER_COUNTS[li]
      const to = estimate
      counting.push((async () => {
        for (let n = from + 1; n <= to; n++) {
          await sleep(30)
          if (!alive()) return
          setHud((h) => ({ ...h, estimate: Math.max(h.estimate, n) }))
        }
        setHud((h) => ({ ...h, layers: h.layers + 1 }))
      })())
    }
    await Promise.all([scan.finished.catch(() => {}), ...counting])
    if (alive()) setHud((h) => ({ ...h, status: 'Selected stack #1' }))
  }

  const sc = useShowcase({
    href: project.href,
    launchRef,
    anchor,
    measure: () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const panel = sc.panelRef.current.getBoundingClientRect()
      const { x: ax, y: ay } = anchor()

      // Built at the focus size; the stack is about 3.4 boxes across and tall
      const b = Math.min((vh * 0.6) / 3.4, (vw * 0.7) / 3.4, 190)
      const W = b * 3.4
      const H = b * 3.4
      sc.stageRef.current.style.setProperty('--b', `${b}px`)
      const kBox = Math.min((panel.height * 0.7) / H, (panel.width * 0.8) / W)
      const toScreen = [vw / 2 - ax, vh * 0.5 - ay]
      const view = 'rotateX(-22deg) rotateY(-36deg)'
      return {
        W, H,
        enterDuration: 700,
        leaveDuration: 500,
        rest: `translate3d(0px, ${panel.height * 0.04}px, 0px) ${s3(kBox * 0.92)} ${view}`,
        box: `translate3d(0px, 0px, 0px) ${s3(kBox)} ${view}`,
        pop: `translate3d(${toScreen[0] * 0.45}px, ${toScreen[1] * 0.45 - vh * 0.05}px, ${H * 0.25}px) ${s3((kBox + 1) / 2)} rotateX(-30deg) rotateY(-60deg)`,
        screen: `translate3d(${toScreen[0]}px, ${toScreen[1]}px, 0px) ${view}`,
        rush: `translate3d(${toScreen[0]}px, ${toScreen[1] - H * 0.1}px, ${H * 1.1}px) ${s3(1.6)} rotateX(-34deg) rotateY(-36deg)`,
      }
    },
    reset: () => {
      run.current++
      clearMasks()
      setLaunch(false)
      stacked.current = false
      appearRef.current.getAnimations().forEach((a) => a.cancel())
      boxRefs.current.forEach((el) => el.getAnimations().forEach((a) => a.cancel()))
      setHud((h) => ({ ...h, show: false }))
    },
    hooks: {
      enter: () => { if (!stacked.current) stack() },
      leave: () => unstack(),
      // Start counting on the way to the middle rather than after arriving
      focus: () => { sleep(350).then(() => { if (sc.stageRef.current?.dataset.stage === 'focus') analyse() }) },
      beforeUnfocus: async () => {
        run.current++
        clearMasks()
        setHud((h) => ({ ...h, show: false }))
      },
    },
    onOpen: async (g) => {
      sc.setState('launch')
      setLaunch(true)
      await animateTo(sc.objectRef.current, [g.rush], { duration: 1000, easing: 'cubic-bezier(0.55, 0, 0.6, 1)' })
    },
  })

  const onLaunchBg = (el) => {
    launchBgRef.current = el
    if (!el || el.dataset.started) return
    el.dataset.started = '1'
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
    el.style.background = dark ? '#0d1117' : '#ffffff'
    el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 1000, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => window.location.assign(project.href), () => {})
  }

  // Mouse movement turns the pallet: around the card while hovering, around
  // the screen while it is in the middle. Eased towards the pointer each frame.
  useEffect(() => {
    if (!sc.mounted) return
    const target = { x: 0, y: 0 }
    const now = { x: 0, y: 0 }
    let frame = 0
    let last = 0
    const tick = (t) => {
      // Ease by elapsed time, so it feels the same at any frame rate
      const k = last ? 1 - Math.exp(-(t - last) / 140) : 0.1
      last = t
      now.x += (target.x - now.x) * k
      now.y += (target.y - now.y) * k
      if (tiltRef.current) tiltRef.current.style.transform = `rotateX(${now.y.toFixed(2)}deg) rotateY(${now.x.toFixed(2)}deg)`
      const more = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.05
      frame = more ? requestAnimationFrame(tick) : 0
      if (!more) last = 0
    }
    const onMove = (e) => {
      const state = sc.stageRef.current?.dataset.stage
      let box
      if (state === 'focus') box = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
      else if (state === 'out') box = sc.panelRef.current.getBoundingClientRect()
      else return
      const nx = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1))
      const ny = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1))
      target.x = nx * (state === 'focus' ? 55 : 35)
      target.y = -ny * 12
      if (!frame) frame = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [sc.mounted])

  const Panel = project.href ? 'a' : 'div'
  const verb = project.href ? 'see the code' : 'count it'
  const overlay = (
    <div className={styles.hud} data-show={hud.show || undefined} aria-live="polite">
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span>Counted faces</span>
          <strong>{hud.faces}</strong>
        </div>
        <div className={styles.stat}>
          <span>Supported estimate</span>
          <strong className={styles.good}>{hud.estimate}</strong>
        </div>
      </div>
      <div className={styles.layers}>
        {[...LAYER_COUNTS].reverse().map((n, i) => (
          <span key={i} data-on={i < hud.layers || undefined}>
            Layer {i + 1} <b>{n} boxes</b>
          </span>
        ))}
      </div>
      <div className={styles.status}>{hud.status}</div>
    </div>
  )

  let boxIndex = 0
  return (
    <>
      <Panel
        {...sc.panelProps}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        aria-label={`${project.title}: stack a pallet and ${verb}`}
      >
        <Image
          ref={imgRef}
          src={project.image}
          width={project.width}
          height={project.height}
          alt={`${project.title} screenshot`}
          sizes="(max-width: 760px) 100vw, 40vw"
          priority={priority}
          className={styles.shot}
        />
      </Panel>
      <ShowcaseStage
        sc={sc}
        label={`${project.title} pallet`}
        action={project.href ? 'See the code' : 'Count again'}
        closeLabel="Put the pallet back"
        overlay={overlay}
      >
        <div className={`${styles.world} ${showcase.bob}`}>
          <div ref={appearRef} className={styles.spin} style={{ transform: 'scale3d(0.01, 0.01, 0.01)' }}>
          <div ref={tiltRef} className={styles.spin}>
          <div ref={spinRef} className={styles.spin}>
            <Pallet />
            {STACK.map((box) => {
              const i = boxIndex++
              return (
                <Cuboid
                  key={box.key}
                  {...BOX}
                  x={box.x}
                  y={box.y}
                  z={box.z}
                  className={styles.box}
                  faceClass={styles.card}
                  innerRef={(el) => { boxRefs.current[i] = el }}
                  render={(face) => {
                    const m = box.masks[face]
                    return (
                      <>
                        {face === 'top' && <span className={styles.tape} />}
                        {m && (
                          <span className={styles.mask} data-mask-layer={box.layer} style={{ '--mc': m.color }}>
                            <span className={styles.chip}>#{m.id} {m.label}</span>
                          </span>
                        )}
                      </>
                    )
                  }}
                />
              )
            })}
            <div ref={scanRef} className={styles.scan} />
          </div>
          </div>
          </div>
        </div>
      </ShowcaseStage>
      {launch && createPortal(
        <div className={showcase.launchLayer} aria-hidden="true">
          <div ref={onLaunchBg} className={showcase.launchBg} />
        </div>,
        document.body
      )}
    </>
  )
}

