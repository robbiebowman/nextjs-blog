import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import styles from './wedding.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, animateTo, s3, useShowcase } from './showcase'

/*
 * Wedding website card: the site's hero painting as a paper diorama.
 *   Hover:        the invitation melts away and the painting comes up out of
 *                 the screenshot, its layers parting like a shadow box.
 *   First click:  it comes to the middle of the screen in its paper mount and
 *                 the layers spring further apart; the mouse turns it.
 *   Second click: we fly in through the layers and on to the site.
 *
 * The layers were cut from the painting with SAM3 (each object whole, on the
 * layer for where it meets the ground), with what they hid painted back in by
 * Qwen Image. Laid flat they make up the painting exactly.
 */

const DIR = '/images/work/wedding'
const ART = 2752 / 1536 // the painting's width : height

// Back to front. x/y/w/h are fractions of the painting; z is how far back the
// layer sits, in units of --depth, multiplied by how far apart they are spread.
const LAYERS = [
  { name: 'sky', z: 10, x: 0, y: 0, w: 1, h: 0.2734 },
  { name: 'clouds', z: 9, x: 0.0403, y: 0, w: 0.9597, h: 0.1237, drift: true },
  { name: 'hills', z: 8, x: 0, y: 0, w: 1, h: 0.2539 },
  { name: 'vineyards', z: 6.5, x: 0, y: 0.1771, w: 1, h: 0.2461 },
  { name: 'back', z: 5, x: 0, y: 0.3223, w: 1, h: 0.2572 },
  { name: 'houses', z: 3.8, x: 0, y: 0.3802, w: 1, h: 0.3294 },
  { name: 'chateau', z: 2.7, x: 0, y: 0.3268, w: 1, h: 0.513 },
  { name: 'courtyard', z: 1.6, x: 0, y: 0.6777, w: 1, h: 0.3223 },
  { name: 'figures', z: 0.9, x: 0.395, y: 0.8001, w: 0.359, h: 0.1888 },
  { name: 'front', z: 0, x: 0, y: 0.6686, w: 1, h: 0.3314 },
]

// How the site shows the painting in the screenshot: CSS cover in a 1440 x 900
// window, so the full height and 86px cropped off each side
const SHOT = { w: 1440, h: 900 }
const COVER = SHOT.h / 1536
const ART_IN_SHOT = { x: (SHOT.w - 2752 * COVER) / 2, w: 2752 * COVER }

const PERSPECTIVE = 1600 // the stage's, for keeping far layers full size
const SITE_BG = '#d6d3d1' // the site's own backdrop while its painting loads

export default function WeddingVisual({ project, launchRef, priority }) {
  const shotRef = useRef(null)
  const worldRef = useRef(null)
  const tiltRef = useRef(null)
  const kickTilt = useRef(null)
  const tilt = useRef({ target: { x: 0, y: 0 }, now: { x: 0, y: 0 }, from: 0 })
  const [armed, setArmed] = useState(false)
  const [launch, setLaunch] = useState(false)

  // Where the painting sits on screen, and the part of it the card shows
  const artRect = () => {
    const s = shotRef.current.getBoundingClientRect()
    const k = s.width / SHOT.w
    return { left: s.left + ART_IN_SHOT.x * k, top: s.top, width: ART_IN_SHOT.w * k, height: s.height, shot: s }
  }

  const anchor = () => {
    const r = artRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }

  // The stage clipped to what the card shows of the screenshot
  const restClip = () => {
    const { shot } = artRect()
    const p = sc.panelRef.current.getBoundingClientRect()
    const l = Math.max(shot.left, p.left)
    const t = Math.max(shot.top, p.top)
    const r = Math.min(shot.right, p.right)
    const b = Math.min(shot.bottom, p.bottom)
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const R = rem
    return `inset(${t}px ${window.innerWidth - r}px ${window.innerHeight - b}px ${l}px round ${0.6 * rem}px ${R}px ${R}px 0px)`
  }

  const clipTo = (to, duration, delay = 0) => {
    const stage = sc.stageRef.current
    const from = getComputedStyle(stage).clipPath
    stage.getAnimations().forEach((a) => a.cancel())
    const a = stage.animate([{ clipPath: from === 'none' ? 'inset(0px round 0px)' : from }, { clipPath: to }], {
      duration, delay, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards',
    })
    return a.finished.catch(() => {})
  }

  const fade = (to, duration, delay = 0) => {
    const w = worldRef.current
    const from = getComputedStyle(w).opacity
    w.getAnimations().filter((a) => !(typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation)).forEach((a) => a.cancel())
    w.animate([{ opacity: from }, { opacity: to }], { duration, delay, easing: 'ease', fill: 'forwards' })
  }

  const sc = useShowcase({
    href: project.href,
    launchRef,
    anchor,
    measure: () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const { x: ax, y: ay } = anchor()
      const art = artRect()

      // Built at the focus size: the painting in its mount, in the middle
      const W = Math.min(vw * 0.78, vh * 0.66 * ART, 1280)
      const H = W / ART
      sc.stageRef.current.style.setProperty('--depth', (H * 0.045).toFixed(2))
      const kRest = art.width / W
      const toScreen = [vw / 2 - ax, vh / 2 - ay + vh * 0.02]
      return {
        W, H,
        enterDuration: 900,
        leaveDuration: 750,
        clip: restClip(),
        rest: `translate3d(0px, 0px, 0px) ${s3(kRest)}`,
        box: `translate3d(0px, ${-art.height * 0.04}px, ${H * 0.05}px) ${s3(kRest * 0.92)} rotateX(16deg) rotateY(-8deg)`,
        pop: `translate3d(${toScreen[0] * 0.5}px, ${toScreen[1] * 0.5 - vh * 0.04}px, ${H * 0.25}px) ${s3((kRest + 1) / 2)} rotateX(22deg) rotateY(-16deg)`,
        screen: `translate3d(${toScreen[0]}px, ${toScreen[1]}px, 0px) rotateX(12deg) rotateY(-6deg)`,
        dive: `translate3d(${toScreen[0]}px, ${toScreen[1] + H * 0.12}px, ${PERSPECTIVE * 0.9}px) ${s3(1.4)} rotateX(4deg)`,
      }
    },
    reset: (g) => {
      setLaunch(false)
      const stage = sc.stageRef.current
      stage.getAnimations().forEach((a) => a.cancel())
      stage.style.clipPath = g.clip
      worldRef.current.getAnimations().filter((a) => !(typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation)).forEach((a) => a.cancel())
      worldRef.current.style.opacity = 0
      settleTilt(0)
    },
    hooks: {
      // The invitation melts into the painting, which comes up out of the card
      enter: (g) => {
        setArmed(true)
        settleTilt(700)
        // From rest it starts clipped to the card, then spills out of it
        if (getComputedStyle(worldRef.current).opacity === '0') {
          sc.stageRef.current.getAnimations().forEach((a) => a.cancel())
          sc.stageRef.current.style.clipPath = g.clip
        }
        clipTo('inset(0px round 0px)', 700, 120)
        fade(1, 260)
      },
      // and settles back into it, the invitation reappearing as it lands
      leave: (g) => {
        tilt.current.target = { x: 0, y: 0 }
        tilt.current.from = Infinity
        kickTilt.current?.()
        clipTo(g.clip, 600, 100)
        fade(0, 220, (g.leaveDuration || 750) - 200)
      },
      focus: () => {
        sc.stageRef.current.getAnimations().forEach((a) => a.cancel())
        sc.stageRef.current.style.clipPath = 'none'
      },
      beforeUnfocus: async () => {
        tilt.current.target = { x: 0, y: 0 }
        kickTilt.current?.()
      },
    },
    // Second click: in through the layers
    onOpen: async (g) => {
      sc.setState('launch')
      setLaunch(true)
      await animateTo(sc.objectRef.current, [g.dive], { duration: 1150, easing: 'cubic-bezier(0.6, 0, 0.8, 0.6)' })
    },
  })

  // Back to square, so the rest pose matches the painting
  function settleTilt(delay) {
    const t = tilt.current
    t.target = { x: 0, y: 0 }
    t.now = { x: 0, y: 0 }
    t.from = performance.now() + delay
    if (tiltRef.current) tiltRef.current.style.transform = ''
  }

  // Load the layers once the card is near, so they are ready for the first hover
  useEffect(() => {
    if (!sc.mounted || armed) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setArmed(true)
    }, { rootMargin: '400px' })
    io.observe(sc.panelRef.current)
    return () => io.disconnect()
  }, [sc.mounted, armed])

  // Mouse movement turns the diorama, eased towards the pointer by elapsed time
  useEffect(() => {
    if (!sc.mounted) return
    const t0 = tilt.current
    let frame = 0
    let last = 0
    const tick = (t) => {
      const k = last ? 1 - Math.exp(-(t - last) / 160) : 0.1
      last = t
      const { target, now } = t0
      now.x += (target.x - now.x) * k
      now.y += (target.y - now.y) * k
      if (tiltRef.current) tiltRef.current.style.transform = `rotateX(${now.y.toFixed(2)}deg) rotateY(${now.x.toFixed(2)}deg)`
      const more = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.05
      frame = more ? requestAnimationFrame(tick) : 0
      if (!more) last = 0
    }
    const kick = () => { if (!frame) frame = requestAnimationFrame(tick) }
    kickTilt.current = kick
    const onMove = (e) => {
      const state = sc.stageRef.current?.dataset.stage
      let box
      if (state === 'focus') box = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
      else if (state === 'out') box = sc.panelRef.current.getBoundingClientRect()
      else return
      if (performance.now() < t0.from) return
      const nx = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1))
      const ny = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1))
      const range = state === 'focus' ? 16 : 10
      t0.target = { x: nx * range, y: -ny * range * 0.6 }
      kick()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [sc.mounted])

  const onLaunchBg = (el) => {
    if (!el || el.dataset.started) return
    el.dataset.started = '1'
    el.style.background = SITE_BG
    el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: 1100, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => window.location.assign(project.href), () => {})
  }

  const pct = (v) => `${(v * 100).toFixed(3)}%`

  return (
    <>
      <a
        {...sc.panelProps}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        aria-label={`${project.title}: open the diorama`}
      >
        <Image
          ref={shotRef}
          src={project.image}
          width={project.width}
          height={project.height}
          alt={`${project.title} screenshot`}
          sizes="(max-width: 760px) 100vw, 60vw"
          priority={priority}
          className={styles.shot}
        />
      </a>
      <ShowcaseStage sc={sc} label={`${project.title} diorama`} action="Visit the site" closeLabel="Put the diorama back">
        <div ref={worldRef} className={styles.world} style={{ opacity: 0 }}>
          <div className={showcase.bob} style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d' }}>
            <div ref={tiltRef} className={styles.tilt}>
              {/* The box the layers stand in: back and four walls, as deep as they are spread.
                  First, so that laid flat the painting is drawn over its back */}
              <div className={styles.box} aria-hidden="true">
                {armed && <img src={`${DIR}/backdrop.webp`} alt="" className={styles.back} draggable={false} />}
                <span className={styles.wall} data-wall="left" />
                <span className={styles.wall} data-wall="right" />
                <span className={styles.wall} data-wall="top" />
                <span className={styles.wall} data-wall="bottom" />
              </div>
              {LAYERS.map((l, i) => (
                <div
                  key={l.name}
                  className={styles.layer}
                  data-layer={l.name}
                  style={{
                    left: pct(l.x), top: pct(l.y), width: pct(l.w), height: pct(l.h),
                    '--z': l.z, '--i': i,
                    transformOrigin: `${pct((0.5 - l.x) / l.w)} ${pct((0.5 - l.y) / l.h)}`,
                  }}
                >
                  {armed && <img src={`${DIR}/${l.name}.webp`} alt="" draggable={false} className={l.drift ? styles.drift : undefined} />}
                </div>
              ))}
              {/* The paper mount, its vines and flowers, in front of everything */}
              <div className={styles.mount} aria-hidden="true">
                <span className={styles.window} />
              </div>
              {armed && <img src={`${DIR}/header.webp`} alt="" className={styles.vines} draggable={false} />}
              {armed && <img src={`${DIR}/footer.webp`} alt="" className={styles.flowers} draggable={false} />}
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
