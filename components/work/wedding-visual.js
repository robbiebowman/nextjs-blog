import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import styles from './wedding.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, s3, useShowcase } from './showcase'
import WeddingHero from './wedding-hero'

/*
 * Wedding website card: the site's home page in miniature, with the château
 * and its valley, built and lit in Blender and drawn live with three.js (see
 * chateau-scene.js), where the site has its painting.
 *   Rest:         a still of the valley fills the card under the site's
 *                 header and frosted cards.
 *   Hover:        the live scene takes over behind them and turns to the pointer.
 *   First click:  the site's cards fade away and the view opens out from the
 *                 card to the whole screen; the pointer looks round it.
 *   The château:  click it (or Visit the site) to swoop down to the front door
 *                 and on to the site.
 *
 * The canvas is always the size of the screen. In the card it is scaled down
 * to cover the card, and clipped to it.
 */

const EASE = 'cubic-bezier(0.45, 0, 0.2, 1)'
// The site's hero is laid out at least this wide, so small screens see the
// desktop page in miniature rather than its phone layout filling the card
const HERO_MIN_W = 1100
const SITE_BG = '#d6d3d1' // the site's own backdrop while its painting loads

export default function WeddingVisual({ project, launchRef, priority }) {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const [near, setNear] = useState(false)
  const [ready, setReady] = useState(false)
  const [launch, setLaunch] = useState(false)
  const clipRef = useRef(null)
  const heroRef = useRef(null)
  const cardHeroRef = useRef(null)
  const fallbackRef = useRef(null)

  const dpr = () => Math.min(2, window.devicePixelRatio || 1)

  const anchor = () => {
    const p = sc.panelRef.current.getBoundingClientRect()
    return { x: p.left + p.width / 2, y: p.top + p.height / 2 }
  }

  // The card's window onto the canvas, in the canvas's own pixels
  const cardClip = (g) => `inset(${g.crop.y}px ${g.crop.x}px ${g.crop.y}px ${g.crop.x}px round ${g.crop.r}px)`
  const fullClip = 'inset(0px 0px 0px 0px round 0px)'
  const clipTo = (to, duration) => {
    const el = clipRef.current
    if (!el) return
    el.getAnimations().forEach((a) => a.cancel())
    const from = getComputedStyle(el).clipPath
    el.style.clipPath = to
    if (duration) el.animate([{ clipPath: from }, { clipPath: to }], { duration, easing: EASE })
  }

  // Draw at the size the canvas is shown at: small in the card, full in focus
  // (within a budget of pixels, so big screens stay smooth)
  const sizeFor = (g, full) => {
    const k = full ? 1 : g.kRest * 1.12
    const budget = Math.sqrt(4.5e6 / (g.W * g.H))
    const s = sceneRef.current
    if (!s) return
    s.frameCard(g.crop.w / g.W, g.crop.w / g.crop.h)
    s.resize(g.W, g.H, Math.min(dpr() * Math.min(1, k), budget))
  }

  const sc = useShowcase({
    href: project.href,
    launchRef,
    anchor,
    measure: () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const p = sc.panelRef.current.getBoundingClientRect()
      const { x: ax, y: ay } = anchor()
      // The canvas is the size of the screen; in the card it is scaled down
      // just enough to cover the card, and clipped to it
      const W = vw
      const H = vh
      const kRest = Math.max(p.width / W, p.height / H)
      const radius = parseFloat(getComputedStyle(sc.panelRef.current).borderTopLeftRadius) || 0
      const crop = { w: p.width / kRest, h: p.height / kRest, r: radius / kRest }
      crop.x = (W - crop.w) / 2
      crop.y = (H - crop.h) / 2
      const dx = vw / 2 - ax
      const dy = vh / 2 - ay
      const rest = `translate3d(0px, 0px, 0px) ${s3(kRest)}`
      const g = {
        W, H, kRest, crop,
        enterDuration: 600,
        leaveDuration: 900,
        rest,
        box: rest, // hover stays in the card; only the scene inside it moves
        pop: `translate3d(${dx * 0.5}px, ${dy * 0.5}px, 0px) ${s3(kRest + (1 - kRest) * 0.4)}`,
        screen: `translate3d(${dx}px, ${dy}px, 0px) ${s3(1)}`,
      }
      const c = canvasRef.current
      if (c) { c.style.width = `${W}px`; c.style.height = `${H}px` }
      // The site's hero, laid out as on a screen the card's shape (and at least
      // HERO_MIN_W wide): on the stage over the canvas's window, in the card
      // scaled down to fit it
      const m = Math.min(1, crop.w / HERO_MIN_W)
      const box = { left: `${crop.x}px`, top: `${crop.y}px`, width: `${crop.w}px`, height: `${crop.h}px` }
      const page = { width: `${crop.w / m}px`, height: `${crop.h / m}px`, transformOrigin: '0 0' }
      if (heroRef.current) Object.assign(heroRef.current.style, page, { left: box.left, top: box.top, transform: `scale(${m})` })
      if (fallbackRef.current) Object.assign(fallbackRef.current.style, box)
      if (cardHeroRef.current) {
        Object.assign(cardHeroRef.current.style, page, { left: '0px', top: '0px', transform: `scale(${kRest * m})`, visibility: 'visible' })
      }
      const state = sc.stageRef.current?.dataset.stage
      if (state !== 'focus' && state !== 'open' && state !== 'launch') clipTo(cardClip(g))
      sizeFor(g, state === 'focus')
      return g
    },
    reset: (g) => {
      setLaunch(false)
      const s = sceneRef.current
      if (!s) return
      s.setAlive(false)
      s.settle(true)
      s.view('rest', 0, { living: 0 })
      sizeFor(g, false)
    },
    hooks: {
      enter: () => {
        setNear(true) // on touch screens nothing loads until the first tap
        const s = sceneRef.current
        if (!s) return
        s.setAlive(true)
        s.view('hover', 900, { living: 0 })
      },
      leave: (g) => {
        const s = sceneRef.current
        if (!s) return
        s.settle()
        s.view('rest', g.leaveDuration - 80, { living: 0 }).then(() => {
          if (sc.stageRef.current?.dataset.stage !== 'focus') { s.setAlive(false); s.settle(true) }
        })
      },
      focus: (g) => {
        // the window opens out to the screen as it grows to fill it
        clipTo(fullClip, 1000)
        const s = sceneRef.current
        if (!s) return
        sizeFor(g, true)
        s.view('focus', 1500, { living: 1 })
      },
      beforeUnfocus: async (g) => {
        clipTo(cardClip(g), 850)
        const s = sceneRef.current
        if (!s) return
        s.settle()
        s.view('hover', 900, { living: 0 }).then(() => sizeFor(g, false))
      },
    },
    // Second click: down to the front door, and through it to the site
    onOpen: async (g) => {
      sc.setState('launch')
      setLaunch(true)
      const s = sceneRef.current
      s?.settle()
      await s?.dive(1700)
    },
  })

  // Start loading the model once the card is near the screen (where there is a
  // mouse to hover with; touch screens wait for a tap, to spare their data)
  useEffect(() => {
    if (!sc.mounted || near) return
    if (!window.matchMedia('(hover: hover)').matches && navigator.maxTouchPoints > 0) return
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true) }, { rootMargin: '600px' })
    io.observe(sc.panelRef.current)
    return () => io.disconnect()
  }, [sc.mounted, near])

  useEffect(() => {
    if (!near || !canvasRef.current) return
    let scene
    let gone = false
    import('./chateau-scene').then(({ createChateau }) => {
      if (gone) return
      scene = createChateau(canvasRef.current, {
        onReady: () => {
          if (gone) return
          const g = sc.geo.current
          if (g) sizeFor(g, sc.stageRef.current?.dataset.stage === 'focus')
          scene.view(sc.stageRef.current?.dataset.stage === 'rest' ? 'rest' : 'hover', 0)
          setReady(true)
        },
      })
      sceneRef.current = scene
      if (process.env.NODE_ENV !== 'production') window.__chateau = scene
      const g = sc.geo.current
      if (g) sizeFor(g, false)
    })
    return () => {
      gone = true
      scene?.dispose()
      sceneRef.current = null
    }
  }, [near])

  // The pointer turns the model: within the card while it is up, anywhere in focus
  useEffect(() => {
    if (!sc.mounted) return
    const onMove = (e) => {
      const state = sc.stageRef.current?.dataset.stage
      const s = sceneRef.current
      if (!s) return
      let box
      if (state === 'focus') box = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
      else if (state === 'out') box = sc.panelRef.current.getBoundingClientRect()
      else return
      const nx = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1))
      const ny = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1))
      s.point(nx, ny, state === 'focus' ? 16 : 10)
      // in focus, the château is what takes you to the site
      if (state === 'focus' && canvasRef.current) canvasRef.current.style.cursor = s.hitsChateau(nx * 1, ny * 1) ? 'pointer' : 'grab'
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [sc.mounted])

  const onLaunchBg = (el) => {
    if (!el || el.dataset.started) return
    el.dataset.started = '1'
    el.style.background = SITE_BG
    el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 1500, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => window.location.assign(project.href), () => {})
  }

  return (
    <>
      <a
        {...sc.panelProps}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        data-ready={ready ? '' : undefined}
        aria-label={`${project.title}: see the château in miniature`}
      >
        <Image
          src={project.restImage}
          width={1500}
          height={1000}
          alt="The wedding site's home page over a 3D model of the château and its valley"
          unoptimized
          priority={priority}
          className={styles.rest}
        />
        <WeddingHero ref={cardHeroRef} className={styles.cardHero} />
      </a>
      <ShowcaseStage sc={sc} label={`${project.title}: the château in miniature`} action="Visit the site" closeLabel="Put the model back">
        <div ref={clipRef} className={styles.clip}>
        {!ready && (
          // Until the model has loaded, its still stands in for it
          // eslint-disable-next-line @next/next/no-img-element
          <img ref={fallbackRef} src={project.restImage} alt="" className={styles.fallback} style={sc.geo.current ? { left: `${sc.geo.current.crop.x}px`, top: `${sc.geo.current.crop.y}px`, width: `${sc.geo.current.crop.w}px`, height: `${sc.geo.current.crop.h}px` } : undefined} />
        )}
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          data-chateau=""
          onClick={(e) => {
            // only a click on the château goes on to the site
            const s = sceneRef.current
            if (sc.stageRef.current?.dataset.stage !== 'focus' || !s) return
            const r = e.currentTarget.getBoundingClientRect()
            if (!s.hitsChateau(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1)) e.stopPropagation()
          }}
        />
        <WeddingHero ref={heroRef} className={styles.stageHero} />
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
