import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import styles from './wedding.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, animateTo, s3, useShowcase } from './showcase'

/*
 * Wedding website card: a miniature of the château, built and lit in Blender
 * and drawn live with three.js (see chateau-scene.js).
 *   Rest:         a still of the model, rendered from the same camera, sits in
 *                 front of the site's screenshot.
 *   Hover:        the model itself takes over, lifts and turns to the pointer.
 *   First click:  it comes to the middle of the screen; birds and clouds come
 *                 out and the mouse turns it round.
 *   Second click: we swoop down to the front door and on to the site.
 */

// Where the model rests in the card: centre and width, as fractions of the card
const REST = { cx: 0.35, cy: 0.62, w: 0.68 }
const ASPECT = 1.5
const SITE_BG = '#d6d3d1' // the site's own backdrop while its painting loads

export default function WeddingVisual({ project, launchRef, priority }) {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const [near, setNear] = useState(false)
  const [ready, setReady] = useState(false)
  const [launch, setLaunch] = useState(false)

  const dpr = () => Math.min(2, window.devicePixelRatio || 1)

  const anchor = () => {
    const p = sc.panelRef.current.getBoundingClientRect()
    return { x: p.left + p.width * REST.cx, y: p.top + p.height * REST.cy }
  }

  // Draw at the size the canvas is shown at: small in the card, full in focus
  const sizeFor = (g, full) => {
    const k = full ? 1 : g.kRest * 1.12
    sceneRef.current?.resize(g.W, g.H, dpr() * Math.min(1, k))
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
      const W = Math.min(vw * 0.86, vh * 0.78 * ASPECT, 1500)
      const H = W / ASPECT
      const kRest = (p.width * REST.w) / W
      const dx = vw / 2 - ax
      const dy = vh / 2 - ay - vh * 0.02
      const g = {
        W, H, kRest,
        enterDuration: 900,
        leaveDuration: 750,
        rest: `translate3d(0px, 0px, 0px) ${s3(kRest)}`,
        box: `translate3d(0px, ${-p.height * 0.07}px, 0px) ${s3(kRest * 1.1)}`,
        pop: `translate3d(${dx * 0.5}px, ${dy * 0.5 - vh * 0.06}px, 0px) ${s3((kRest + 1) / 2)}`,
        screen: `translate3d(${dx}px, ${dy}px, 0px) ${s3(1)}`,
      }
      const c = canvasRef.current
      if (c) { c.style.width = `${W}px`; c.style.height = `${H}px` }
      sizeFor(g, sc.stageRef.current?.dataset.stage === 'focus')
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
        const s = sceneRef.current
        if (!s) return
        sizeFor(g, true)
        s.view('focus', 1100, { living: 1 })
      },
      beforeUnfocus: async (g) => {
        const s = sceneRef.current
        if (!s) return
        s.settle()
        s.view('hover', 800, { living: 0 }).then(() => sizeFor(g, false))
      },
    },
    // Second click: down to the front door, and through it to the site
    onOpen: async (g) => {
      sc.setState('launch')
      setLaunch(true)
      const s = sceneRef.current
      s?.settle()
      // The canvas grows past the screen's edges as the camera swoops in
      animateTo(sc.objectRef.current, [`${g.screen} scale(1.8)`], { duration: 1500, easing: 'cubic-bezier(0.55, 0, 0.9, 0.5)' })
      await s?.dive(1500)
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
      s.point(nx, ny, state === 'focus' ? 40 : 12)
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
          src={project.image}
          width={project.width}
          height={project.height}
          alt={`${project.title} screenshot`}
          sizes="(max-width: 760px) 100vw, 60vw"
          priority={priority}
          className={styles.shot}
        />
        <Image
          src={project.restImage}
          width={1500}
          height={1000}
          alt="A miniature model of the château, its courtyard, gardens and vineyards"
          unoptimized
          className={styles.rest}
          style={{ left: `${(REST.cx - REST.w / 2) * 100}%`, top: `${REST.cy * 100}%`, width: `${REST.w * 100}%` }}
        />
      </a>
      <ShowcaseStage sc={sc} label={`${project.title}: the château in miniature`} action="Visit the site" closeLabel="Put the model back">
        {!ready && (
          // Until the model has loaded, its still stands in for it
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.restImage} alt="" className={styles.fallback} />
        )}
        <canvas ref={canvasRef} className={styles.canvas} data-chateau="" />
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
