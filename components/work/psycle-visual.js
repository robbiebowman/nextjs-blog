import { useRef, useState } from 'react'
import Image from 'next/image'
import styles from './psycle.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, s3, sleep, useShowcase } from './showcase'

/*
 * Psycle Counter card.
 *   Hover:        a pallet appears and sixteen boxes drop onto it, layer by layer.
 *   First click:  the pallet comes to the middle of the screen and twirls, then
 *                 a scan sweeps down the stack and each face it can see gets a
 *                 coloured mask and label, as SAM3 does in the app, while the
 *                 count adds up.
 *   Second click: count again.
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
        { duration: 520, delay: 120 + i * 55, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'both' }
      )
    })
  }

  const unstack = () => {
    stacked.current = false
    const n = boxRefs.current.length
    boxRefs.current.forEach((el, i) => {
      el.getAnimations().forEach((a) => a.cancel())
      el.animate([{ transform: 'translateY(0) scale3d(1, 1, 1)' }, { transform: `translateY(${u(-2.5)}) scale3d(0.01, 0.01, 0.01)` }], {
        duration: 280, delay: (n - 1 - i) * 14, easing: 'ease-in', fill: 'both',
      })
    })
    appearRef.current.animate([{ transform: 'scale3d(1, 1, 1)' }, { transform: 'scale3d(0.01, 0.01, 0.01)' }], {
      duration: 260, delay: 220, easing: 'ease-in', fill: 'forwards',
    })
  }

  const clearMasks = () => {
    sc.stageRef.current?.querySelectorAll('[data-lit]').forEach((m) => delete m.dataset.lit)
  }

  // Twirl, then scan down the stack lighting up each face it finds
  const analyse = async () => {
    const me = ++run.current
    const alive = () => run.current === me
    clearMasks()
    setHud({ show: true, faces: 0, estimate: 0, layers: 0, status: 'Analysing pallet' })
    spinRef.current.getAnimations().forEach((a) => a.cancel())
    await spinRef.current
      .animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' }], { duration: 1700, easing: 'cubic-bezier(0.55, 0, 0.3, 1)' })
      .finished.catch(() => {})
    if (!alive()) return

    setHud((h) => ({ ...h, status: 'Segmenting faces' }))
    const top = DECK_TOP - LAYERS.length * LAYER_H - 0.15
    const scan = scanRef.current.animate(
      [
        { transform: `translateY(${u(top)}) rotateX(90deg)`, opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { opacity: 1, offset: 0.9 },
        { transform: `translateY(${u(DECK_TOP)}) rotateX(90deg)`, opacity: 0 },
      ],
      { duration: 1800, easing: 'linear', fill: 'forwards' }
    )
    let faces = 0
    // Top layer first, as the scan reaches it
    for (let li = LAYERS.length - 1; li >= 0; li--) {
      await sleep(li === LAYERS.length - 1 ? 260 : 420)
      if (!alive()) return
      const masks = [...sc.stageRef.current.querySelectorAll(`[data-mask-layer="${li}"]`)]
      for (const m of masks) {
        m.dataset.lit = ''
        faces += 1
        setHud((h) => ({ ...h, faces }))
        await sleep(60)
      }
      setHud((h) => ({ ...h, layers: LAYERS.length - li }))
    }
    await scan.finished.catch(() => {})
    if (!alive()) return

    // Count up to the estimate
    const total = LAYER_COUNTS.reduce((a, b) => a + b, 0)
    for (let n = 1; n <= total; n++) {
      setHud((h) => ({ ...h, estimate: n }))
      await sleep(40)
      if (!alive()) return
    }
    setHud((h) => ({ ...h, status: 'Selected stack #1' }))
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
      }
    },
    reset: () => {
      run.current++
      clearMasks()
      stacked.current = false
      appearRef.current.getAnimations().forEach((a) => a.cancel())
      boxRefs.current.forEach((el) => el.getAnimations().forEach((a) => a.cancel()))
      setHud((h) => ({ ...h, show: false }))
    },
    hooks: {
      enter: () => { if (!stacked.current) stack() },
      leave: () => unstack(),
      afterFocus: () => analyse(),
      beforeUnfocus: async () => {
        run.current++
        clearMasks()
        setHud((h) => ({ ...h, show: false }))
      },
    },
    onOpen: async () => {
      await analyse()
      return 'stay'
    },
  })

  const Panel = project.href ? 'a' : 'div'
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
        aria-label={`${project.title}: stack a pallet and count it`}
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
        action="Count again"
        closeLabel="Put the pallet back"
        overlay={overlay}
      >
        <div className={`${styles.world} ${showcase.bob}`}>
          <div ref={appearRef} className={styles.spin} style={{ transform: 'scale3d(0.01, 0.01, 0.01)' }}>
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
      </ShowcaseStage>
    </>
  )
}

