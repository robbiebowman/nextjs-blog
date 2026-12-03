import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Barlow_Condensed } from 'next/font/google'
import styles from './labhairt.module.css'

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const s3 = (k) => `scale3d(${k}, ${k}, ${k})`

// Animate an element's transform from wherever it is now through the given frames.
// Resolves true when finished, false if another animation replaced it.
const running = new WeakMap()
function animateTo(el, frames, options) {
  const from = getComputedStyle(el).transform
  const keyframes = [
    { transform: from === 'none' ? 'none' : from },
    ...frames.map((f) => (typeof f === 'string' ? { transform: f } : f)),
  ]
  const anim = el.animate(keyframes, { fill: 'forwards', ...options })
  const prev = running.get(el)
  if (prev) prev.cancel()
  running.set(el, anim)
  const target = keyframes[keyframes.length - 1].transform
  return anim.finished.then(
    () => {
      el.style.transform = target
      anim.cancel()
      if (running.get(el) === anim) running.delete(el)
      return true
    },
    () => false
  )
}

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
  const panelRef = useRef(null)
  const imgRef = useRef(null)
  const stageRef = useRef(null)
  const caseRef = useRef(null)
  const lidRef = useRef(null)
  const slotRef = useRef(null)
  const openBtnRef = useRef(null)
  const geo = useRef(null)
  const busy = useRef(false)
  const hovering = useRef(false)
  const entering = useRef(null)
  const [mounted, setMounted] = useState(false)
  const [launch, setLaunch] = useState(null)

  const getState = () => stageRef.current?.dataset.state
  const setState = (s) => {
    if (stageRef.current) {
      stageRef.current.dataset.state = s
      // Only reachable by keyboard or screen reader while the tape is in focus
      stageRef.current.inert = s !== 'focus'
    }
    if (panelRef.current) panelRef.current.dataset.state = s === 'shelf' ? 'shelf' : 'out'
  }

  // Where the tape's face is on screen right now
  const faceCentre = () => {
    const img = imgRef.current.getBoundingClientRect()
    const s = img.width / SHOT_WIDTH
    return { s, img, x: img.left + (FACE.x + FACE.w / 2) * s, y: img.top + (FACE.y + FACE.h / 2) * s }
  }

  // Sizes and poses, in viewport pixels, from where the screenshot is drawn right now
  const measure = useCallback(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const panel = panelRef.current.getBoundingClientRect()
    const { s, img, x: sx, y: sy } = faceCentre()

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

    const g = {
      W, H, D, CW, CH: CW * CASSETTE_RATIO,
      // Face on, its front flush with the screenshot
      shelf: `${s3(kShelf)} translateZ(${-D / 2}px)`,
      lift: `translate3d(${-Hbox * 0.04}px, ${-Hbox * 0.1}px, ${Hbox * 0.3}px) ${s3(kShelf * 1.12)} translateZ(${-D / 2}px) rotateX(-10deg) rotateY(14deg)`,
      box: `translate3d(${toBox[0]}px, ${toBox[1]}px, 0px) ${s3(kBox)} rotateY(24deg) rotateX(8deg)`,
      pop: `translate3d(${toBox[0] + (toScreen[0] - toBox[0]) * 0.45}px, ${toBox[1] + (toScreen[1] - toBox[1]) * 0.45 - vh * 0.06}px, ${H * 0.35}px) ${s3((kBox + 1) / 2)} rotateY(40deg) rotateX(18deg) rotateZ(-4deg)`,
      screen: `translate3d(${toScreen[0]}px, ${toScreen[1]}px, 0px) rotateX(26deg) rotateY(28deg) rotateZ(-7deg)`,
      lidClosed: `translateZ(${D / 2}px)`,
      lidOpen: `translateZ(${D / 2}px) rotateY(-118deg)`,
      tapeIn: `translateZ(${-D / 2 + 2}px) rotate(90deg)`,
      tapeOut: `translate3d(${W * 0.3}px, ${H * 0.04}px, ${D / 2 + H * 0.3}px) rotateX(-22deg) rotate(-2deg)`,
    }
    geo.current = g

    const st = stageRef.current.style
    st.setProperty('--w', `${W}px`)
    st.setProperty('--h', `${H}px`)
    st.setProperty('--d', `${D}px`)
    st.setProperty('--cw', `${CW}px`)
    st.setProperty('--ch', `${g.CH}px`)
    const pt = panelRef.current.style
    pt.setProperty('--gap-left', `${img.left - panel.left + GAP.x * s}px`)
    pt.setProperty('--gap-top', `${img.top - panel.top + GAP.y * s}px`)
    pt.setProperty('--gap-w', `${GAP.w * s}px`)
    pt.setProperty('--gap-h', `${GAP.h * s}px`)
    caseRef.current.style.left = `${sx - W / 2}px`
    caseRef.current.style.top = `${sy - H / 2}px`
    return g
  }, [])

  const resetToShelf = useCallback(() => {
    if (!stageRef.current) return
    const g = measure()
    for (const el of [caseRef.current, lidRef.current, slotRef.current]) el.getAnimations().forEach((a) => a.cancel())
    caseRef.current.style.transform = g.shelf
    lidRef.current.style.transform = g.lidClosed
    slotRef.current.style.transform = g.tapeIn
    delete caseRef.current.dataset.returning
    document.documentElement.style.overflow = ''
    busy.current = false
    entering.current = null
    setState('shelf')
  }, [measure])

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!mounted) return
    resetToShelf()
    // Keep the case pinned to the box while the page scrolls under the cursor
    const follow = () => {
      if (getState() !== 'out' || !geo.current) return
      const { x, y } = faceCentre()
      caseRef.current.style.left = `${x - geo.current.W / 2}px`
      caseRef.current.style.top = `${y - geo.current.H / 2}px`
    }
    const onResize = () => { if (getState() === 'shelf') resetToShelf() }
    // Back button from the site: put the tape back in its place
    const onShow = (e) => { if (e.persisted) { setLaunch(null); resetToShelf() } }
    window.addEventListener('scroll', follow, { passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.removeEventListener('scroll', follow)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pageshow', onShow)
      document.documentElement.style.overflow = ''
    }
  }, [mounted, resetToShelf])

  // Hover: out of the row and into the middle of the box
  const enter = useCallback(() => {
    if (busy.current) return entering.current
    const state = getState()
    if (state === 'out' && entering.current) return entering.current
    if (state !== 'shelf' && state !== 'out') return null
    const g = state === 'shelf' ? measure() : geo.current
    if (state === 'shelf') caseRef.current.style.transform = g.shelf
    delete caseRef.current.dataset.returning
    setState('out')
    entering.current = animateTo(caseRef.current, [{ transform: g.lift, offset: 0.3 }, g.box], {
      duration: 950,
      easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)',
    })
    return entering.current
  }, [measure])

  const leave = useCallback(async () => {
    if (busy.current || getState() !== 'out') return
    entering.current = null
    const g = geo.current
    // Fade back to the screenshot's own pixels as it settles into place
    caseRef.current.dataset.returning = ''
    const done = await animateTo(caseRef.current, [{ transform: g.lift, offset: 0.65 }, g.shelf], {
      duration: 700,
      easing: 'cubic-bezier(0.5, 0, 0.3, 1)',
    })
    if (done && !busy.current && !entering.current && !hovering.current) setState('shelf')
  }, [])

  // First click: out of the box, lying closed in the middle of the screen
  const focus = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    if (getState() === 'shelf') { busy.current = false; await enter(); busy.current = true }
    else if (entering.current) await entering.current
    const g = measure()
    document.documentElement.style.overflow = 'hidden'
    setState('focus')
    await animateTo(caseRef.current, [{ transform: g.pop, offset: 0.45 }, g.screen], {
      duration: 1000,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    })
    busy.current = false
    openBtnRef.current?.focus({ preventScroll: true })
  }, [enter, measure])

  // Back into the box (Esc, backdrop or close button)
  const unfocus = useCallback(async () => {
    if (busy.current || getState() !== 'focus') return
    busy.current = true
    const g = geo.current
    setState('out')
    document.documentElement.style.overflow = ''
    await animateTo(caseRef.current, [{ transform: g.pop, offset: 0.55 }, g.box], {
      duration: 850,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    })
    busy.current = false
    entering.current = Promise.resolve(true)
    if (!hovering.current) leave()
  }, [leave])

  // Second click: open the case, out comes the tape, and away we go
  const open = useCallback(async () => {
    if (busy.current || getState() !== 'focus') return
    busy.current = true
    const g = geo.current
    setState('open')
    animateTo(lidRef.current, [g.lidOpen], { duration: 600, easing: 'cubic-bezier(0.3, 0.8, 0.3, 1)' })
    await sleep(240)
    await animateTo(slotRef.current, [g.tapeOut], { duration: 560, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' })
    const r = slotRef.current.getBoundingClientRect()
    setState('launch')
    setLaunch({ cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: Math.max(r.width, r.height) })
  }, [])

  const activate = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.location.assign(project.href)
      return
    }
    if (getState() === 'focus') open()
    else focus()
  }, [focus, open, project.href])

  useEffect(() => {
    if (launchRef) launchRef.current = activate
  }, [launchRef, activate])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') unfocus() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [unfocus])

  const onPanelClick = (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    activate()
  }

  const fontVar = { '--font-cover': cover.style.fontFamily }

  const stage = (
    <div
      ref={stageRef}
      className={styles.stage}
      data-state="shelf"
      style={fontVar}
      role="dialog"
      aria-modal="false"
      aria-label={`${project.title} cassette`}
    >
      <div className={styles.backdrop} onClick={unfocus} />
      <div ref={caseRef} className={styles.case} onClick={open}>
        <div className={styles.caseInner}>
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
      </div>
      <div className={styles.caption}>
        <button ref={openBtnRef} type="button" className={styles.openButton} onClick={open}>
          Open the tape
        </button>
      </div>
      <button type="button" className={styles.close} onClick={unfocus} aria-label="Put the tape back">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )

  return (
    <>
      <a
        ref={panelRef}
        href={project.href}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        data-state="shelf"
        aria-label={`${project.title}: take a tape out`}
        onPointerEnter={() => { hovering.current = true; enter() }}
        onPointerLeave={() => { hovering.current = false; leave() }}
        onFocus={enter}
        onBlur={() => { if (!hovering.current) leave() }}
        onClick={onPanelClick}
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
      {mounted && createPortal(stage, document.body)}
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
    <div className={styles.launchLayer} style={style} aria-hidden="true">
      <div ref={bgRef} className={styles.launchBg} style={{ background: PAPER }} />
      <div ref={tapeRef} className={styles.launchTape} style={{ left: cx - w / 2, top: cy - h / 2, width: w, height: h }}>
        <Cassette playing />
      </div>
    </div>,
    document.body
  )
}
