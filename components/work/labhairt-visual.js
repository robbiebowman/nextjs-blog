import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Barlow_Condensed } from 'next/font/google'
import styles from './labhairt.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, animateTo, s3, sleep, useShowcase } from './showcase'

/*
 * Labhairt card.
 *   Hover:        the Spanish tape lifts out of the row in the screenshot and
 *                 turns to face you in the middle of the image box.
 *   First click:  the case pops out of the box and lies closed in the centre of
 *                 the screen over a soft backdrop.
 *   Second click: the lid opens, the tape slides out and sweeps towards you as
 *                 the screen fades to Labhairt's paper colour, then we go there.
 * The case lives in a fixed, full-screen 3D stage so it can leave the box. It is
 * built at its zoomed-in size and scaled down for the row and box poses. Its
 * look follows Labhairt's own cassette case and cassette.
 */

const cover = Barlow_Condensed({ subsets: ['latin'], weight: '700', display: 'swap' })

// The Spanish tape in the "Your first conversations" row, in the screenshot's 1440×900 pixels
const SHOT_WIDTH = 1440
const FACE = { x: 491, y: 629, w: 162, h: 238 }
// The patch to cover once it's gone: the case, its edges and its shadow
const GAP = { x: 486, y: 613, w: 182, h: 262 }
const CASE_W = FACE.w / FACE.h // width : height of the case
const CASE_D = 0.1 // depth : height
const CASSETTE_RATIO = 128 / 200 // height : width of the cassette drawing
const PAPER = '#ded7c2' // Labhairt's page colour

// Labhairt's cassette, drawn at 200×128, in the Spanish series' colours
const HUB = 11
const FULL = 33
export function Cassette({ progress = 0.15, playing = false }) {
  const id = useId().replace(/:/g, '')
  const radius = (share) => Math.sqrt(HUB * HUB + share * (FULL * FULL - HUB * HUB))
  const left = radius(1 - progress)
  const right = radius(progress)
  const hub = (cx, r) => (
    <g className={styles.hub} style={{ animationDuration: `${(Math.round(r / 4) * 0.12).toFixed(2)}s`, transformOrigin: `${cx}px 47px` }}>
      <circle cx={cx} cy="47" r="8.5" fill="#f3ecd8" />
      <circle cx={cx} cy="47" r="4.6" fill="#2a2925" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <rect key={a} x={cx - 1.1} y="38.6" width="2.2" height="3.4" fill="#2a2925" transform={`rotate(${a} ${cx} 47)`} />
      ))}
    </g>
  )
  return (
    <svg viewBox="0 0 200 128" className={styles.cassette} data-playing={playing || undefined} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}l`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f2ead3" /><stop offset="1" stopColor="#e2d7bb" /></linearGradient>
        <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset=".35" stopColor="#fff" stopOpacity=".04" /><stop offset=".36" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".18" /></linearGradient>
      </defs>
      <circle cx="62" cy="47" r={left} fill="#4a3324" />
      <circle cx="138" cy="47" r={right} fill="#4a3324" />
      <path fillRule="evenodd" fill="#2b2a26" d="M8 4h184a4 4 0 0 1 4 4v112a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM74 35h52a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H74a3 3 0 0 1-3-3V38a3 3 0 0 1 3-3ZM62 36a11 11 0 1 0 0 22a11 11 0 1 0 0-22ZM138 36a11 11 0 1 0 0 22a11 11 0 1 0 0-22Z" />
      <path fillRule="evenodd" fill={`url(#${id}l)`} d="M16 10h168a3 3 0 0 1 3 3v68a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3ZM73 34h54a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H73a4 4 0 0 1-4-4V38a4 4 0 0 1 4-4ZM62 34.5a12.5 12.5 0 1 0 0 25a12.5 12.5 0 1 0 0-25ZM138 34.5a12.5 12.5 0 1 0 0 25a12.5 12.5 0 1 0 0-25Z" />
      <rect x="13" y="16" width="174" height="5" fill="#b33236" />
      <rect x="13" y="22" width="174" height="2.5" fill="#e5ba58" />
      <rect x="13" y="69" width="174" height="2.5" fill="#e5ba58" />
      <rect x="13" y="72.5" width="174" height="5" fill="#e6b64b" />
      <text x="18" y="31.5" fontSize="6.5" fontWeight="700" fill="#11253d" fontFamily="var(--font-cover), sans-serif" letterSpacing=".4">LABHAIRT</text>
      <text x="182" y="31.5" fontSize="5" fill="#11253d" textAnchor="end" fontFamily="'Courier New', monospace">SIDE A</text>
      <text x="18" y="65" fontSize="4.4" fill="#59594c" fontFamily="'Courier New', monospace">TYPE I · NORMAL BIAS</text>
      <text x="182" y="65" fontSize="4.4" fill="#59594c" textAnchor="end" fontFamily="'Courier New', monospace">C-20</text>
      <path d="M46 124l7-28h94l7 28Z" fill="#353430" stroke="#1d1c19" strokeWidth=".8" />
      <circle cx="74" cy="113" r="3.4" fill="#141412" />
      <circle cx="126" cy="113" r="3.4" fill="#141412" />
      <rect x="93" y="108" width="14" height="9" rx="1" fill="#141412" />
      {[[10, 10], [190, 10], [10, 118], [190, 118], [100, 101]].map(([x, y]) => (
        <g key={`${x}-${y}`}><circle cx={x} cy={y} r="2.3" fill="#8e8c82" /><path d={`M${x - 1.4} ${y}h2.8`} stroke="#3a3935" strokeWidth=".7" /></g>
      ))}
      {hub(62, left)}
      {hub(138, right)}
      <rect x="4" y="4" width="192" height="120" rx="4" fill={`url(#${id}g)`} />
    </svg>
  )
}

export default function LabhairtVisual({ project, launchRef, priority }) {
  const imgRef = useRef(null)
  const lidRef = useRef(null)
  const slotRef = useRef(null)
  const [launch, setLaunch] = useState(null)
  const [cw, setCw] = useState(0)

  // Where the tape's face is on screen right now
  const face = () => {
    const img = imgRef.current.getBoundingClientRect()
    const s = img.width / SHOT_WIDTH
    return { s, img, x: img.left + (FACE.x + FACE.w / 2) * s, y: img.top + (FACE.y + FACE.h / 2) * s }
  }

  const sc = useShowcase({
    href: project.href,
    launchRef,
    anchor: face,
    // Sizes and poses, in viewport pixels, from where the screenshot is drawn right now
    measure: () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const panel = sc.panelRef.current.getBoundingClientRect()
      const { s, img, x: sx, y: sy } = face()

      // Built at the focus size; scaled down for the box and the row
      const H = Math.min(vh * 0.62, (vw * 0.62) / CASE_W, 580)
      const W = H * CASE_W
      const D = H * CASE_D
      const Hbox = Math.min(panel.height * 0.72, (panel.width * 0.42) / CASE_W)
      const kBox = Hbox / H
      const kShelf = (FACE.h * s) / H
      const toBox = [panel.left + panel.width / 2 - sx, panel.top + panel.height / 2 - sy]
      const toScreen = [vw / 2 - sx, vh * 0.46 - sy]
      // The cassette lies on its side in the tray
      const CW = H * (225 / 238) * 0.97
      setCw(CW)

      const pt = sc.panelRef.current.style
      pt.setProperty('--gap-left', `${img.left - panel.left + GAP.x * s}px`)
      pt.setProperty('--gap-top', `${img.top - panel.top + GAP.y * s}px`)
      pt.setProperty('--gap-w', `${GAP.w * s}px`)
      pt.setProperty('--gap-h', `${GAP.h * s}px`)

      return {
        W, H, D,
        // Face on, its front flush with the screenshot
        rest: `${s3(kShelf)} translateZ(${-D / 2}px)`,
        lift: `translate3d(${-Hbox * 0.04}px, ${-Hbox * 0.1}px, ${Hbox * 0.3}px) ${s3(kShelf * 1.12)} translateZ(${-D / 2}px) rotateX(-10deg) rotateY(14deg)`,
        box: `translate3d(${toBox[0]}px, ${toBox[1]}px, 0px) ${s3(kBox)} rotateY(24deg) rotateX(8deg)`,
        pop: `translate3d(${toBox[0] + (toScreen[0] - toBox[0]) * 0.45}px, ${toBox[1] + (toScreen[1] - toBox[1]) * 0.45 - vh * 0.06}px, ${H * 0.35}px) ${s3((kBox + 1) / 2)} rotateY(40deg) rotateX(18deg) rotateZ(-4deg)`,
        screen: `translate3d(${toScreen[0]}px, ${toScreen[1]}px, 0px) rotateX(26deg) rotateY(28deg) rotateZ(-7deg)`,
        lidClosed: `translateZ(${D / 2}px)`,
        lidOpen: `translateZ(${D / 2}px) rotateY(-118deg)`,
        tapeIn: `translateZ(${-D / 2 + 2}px) rotate(90deg)`,
        tapeOut: `translate3d(${W * 0.3}px, ${H * 0.04}px, ${D / 2 + H * 0.3}px) rotateX(-22deg) rotate(-2deg)`,
      }
    },
    reset: (g) => {
      lidRef.current.style.transform = g.lidClosed
      slotRef.current.style.transform = g.tapeIn
      delete sc.objectRef.current.dataset.returning
      setLaunch(null)
    },
    hooks: {
      enter: () => { delete sc.objectRef.current.dataset.returning },
      // Fade back to the screenshot's own pixels as it settles into place
      leave: () => { sc.objectRef.current.dataset.returning = '' },
    },
    // Second click: open the case, out comes the tape, and away we go
    onOpen: async (g) => {
      animateTo(lidRef.current, [g.lidOpen], { duration: 600, easing: 'cubic-bezier(0.3, 0.8, 0.3, 1)' })
      await sleep(240)
      await animateTo(slotRef.current, [g.tapeOut], { duration: 560, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' })
      const r = slotRef.current.getBoundingClientRect()
      sc.setState('launch')
      setLaunch({ cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: Math.max(r.width, r.height) })
    },
  })

  const fontVar = { '--font-cover': cover.style.fontFamily, '--cw': `${cw}px`, '--ch': `${cw * CASSETTE_RATIO}px` }

  return (
    <>
      <a
        {...sc.panelProps}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        aria-label={`${project.title}: take a tape out`}
      >
        <Image
          ref={imgRef}
          src={project.image}
          width={project.width}
          height={project.height}
          alt={`${project.title} screenshot`}
          sizes="(max-width: 760px) 100vw, 60vw"
          priority={priority}
          className={styles.shot}
        />
        <span className={styles.gap} aria-hidden="true" />
      </a>
      <ShowcaseStage sc={sc} label={`${project.title} cassette`} action="Open the tape" closeLabel="Put the tape back" style={fontVar}>
        <div className={`${styles.caseInner} ${showcase.bob}`}>
          <div className={styles.back} />
          <div className={styles.tray} />
          <div ref={slotRef} className={styles.slot}>
            <Cassette />
          </div>
          <div className={styles.spine}>
            <div className={styles.spineInsert}>
              <span className={styles.spineBrand}>LABHAIRT</span>
              <span className={styles.spineTitle}>Spanish <span>from zero</span></span>
              <span className={styles.spineCode}>ES-7912</span>
            </div>
          </div>
          <div className={styles.edgeRight} />
          <div className={styles.edgeTop} />
          <div className={styles.edgeBottom} />
          <div ref={lidRef} className={styles.lid}>
            <div className={styles.lidFront}>
              <div className={styles.insert}>
                <div className={styles.imprint}><strong>LABHAIRT</strong><span>LANGUAGE SERIES</span></div>
                <div className={styles.title}>Spanish<span>From zero</span></div>
                <div className={styles.scene} />
                <div className={styles.label}>
                  <span className={styles.stripes} />
                  <div className={styles.catalogue}><span>ES-7912</span><span>20 tapes</span></div>
                  <span className={styles.level}>Beginner</span>
                </div>
              </div>
              <span className={styles.hinge} />
              <span className={styles.glare} />
              {/* The tape exactly as the screenshot shows it, so lifting it out is seamless */}
              <span className={styles.shotFace} />
            </div>
            <div className={styles.lidBack}><span /></div>
          </div>
        </div>
      </ShowcaseStage>
      {launch && <LaunchLayer {...launch} href={project.href} style={fontVar} />}
    </>
  )
}

// The tape sweeps towards you and past, while the page fades to Labhairt's paper
function LaunchLayer({ cx, cy, w, href, style }) {
  const tapeRef = useRef(null)
  const bgRef = useRef(null)

  useEffect(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const dx = vw / 2 - cx
    const dy = vh / 2 - cy
    const S = (2.2 * Math.max(vw, vh)) / w
    const duration = 1250

    tapeRef.current.animate(
      [
        { transform: 'translate(0, 0) rotate(-2deg) scale(1)', opacity: 1, filter: 'blur(0px)' },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 14}px) rotate(-1deg) scale(1.5)`, opacity: 1, filter: 'blur(0px)', offset: 0.35 },
        { transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) rotate(0deg) scale(${S * 0.4})`, opacity: 0.85, filter: 'blur(1px)', offset: 0.7 },
        { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(${S})`, opacity: 0, filter: 'blur(6px)' },
      ],
      { duration, easing: 'cubic-bezier(0.5, 0, 0.6, 1)', fill: 'forwards' }
    )
    const bg = bgRef.current.animate(
      [{ opacity: 0 }, { opacity: 0.55, offset: 0.4 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }],
      { duration, easing: 'ease-in-out', fill: 'forwards' }
    )
    bg.finished.then(() => window.location.assign(href), () => {})
  }, [cx, cy, w, href])

  const h = w * CASSETTE_RATIO
  return createPortal(
    <div className={showcase.launchLayer} style={style} aria-hidden="true">
      <div ref={bgRef} className={showcase.launchBg} style={{ background: PAPER }} />
      <div ref={tapeRef} className={styles.launchTape} style={{ left: cx - w / 2, top: cy - h / 2, width: w, height: h }}>
        <Cassette playing />
      </div>
    </div>,
    document.body
  )
}
