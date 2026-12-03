import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './showcase.module.css'

/*
 * Shared choreography for the interactive project visuals.
 *
 * Each project has a 3D object that lives in a fixed, full-screen stage so it
 * can leave its card. It moves through these states (on the stage's
 * data-stage attribute; the card's data-panel is 'rest' or 'out'):
 *
 *   rest   hidden; the card's own image shows
 *   out    hover: the object comes up in the card
 *   focus  first click: the object sits in the middle of the screen
 *   open   second click: the project's own animation, which ends by
 *   launch going to the project
 *
 * A project supplies measure() for its sizes and poses (rest, box, pop,
 * screen, and an optional lift between rest and box), anchor() for where its
 * resting spot is on screen, and onOpen() for the second click.
 */

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const s3 = (k) => `scale3d(${k}, ${k}, ${k})`

// Animate an element's transform from wherever it is now through the given frames.
// Resolves true when finished, false if another animation replaced it.
const running = new WeakMap()
export function animateTo(el, frames, options) {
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

const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export function useShowcase({ href, measure, anchor, reset, onOpen, hooks = {}, launchRef }) {
  const panelRef = useRef(null)
  const stageRef = useRef(null)
  const objectRef = useRef(null)
  const openBtnRef = useRef(null)
  const geo = useRef(null)
  const busy = useRef(false)
  const hovering = useRef(false)
  const entering = useRef(null)
  const [mounted, setMounted] = useState(false)

  // Keep the latest callbacks without re-subscribing listeners
  const cb = useRef({})
  cb.current = { measure, anchor, reset, onOpen, hooks }

  const getState = () => stageRef.current?.dataset.stage
  const setState = useCallback((s) => {
    const stage = stageRef.current
    if (stage) {
      stage.dataset.stage = s
      // Only reachable by keyboard or screen reader while in focus
      stage.inert = s !== 'focus'
    }
    if (panelRef.current) panelRef.current.dataset.panel = s === 'rest' ? 'rest' : 'out'
  }, [])

  const place = (g) => {
    const { x, y } = cb.current.anchor()
    objectRef.current.style.left = `${x - g.W / 2}px`
    objectRef.current.style.top = `${y - g.H / 2}px`
  }

  const remeasure = useCallback(() => {
    const g = cb.current.measure()
    geo.current = g
    const st = stageRef.current.style
    st.setProperty('--w', `${g.W}px`)
    st.setProperty('--h', `${g.H}px`)
    st.setProperty('--d', `${g.D || 0}px`)
    place(g)
    return g
  }, [])

  const resetToRest = useCallback(() => {
    if (!stageRef.current) return
    const g = remeasure()
    objectRef.current
      .getAnimations({ subtree: true })
      .filter((a) => !(typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation))
      .forEach((a) => a.cancel())
    objectRef.current.style.transform = g.rest
    cb.current.reset?.(g)
    document.documentElement.style.overflow = ''
    busy.current = false
    entering.current = null
    setState('rest')
  }, [remeasure, setState])

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!mounted) return
    resetToRest()
    // Stay pinned to the card while the page scrolls under the cursor
    const follow = () => { if (getState() === 'out' && geo.current) place(geo.current) }
    const onResize = () => { if (getState() === 'rest') resetToRest() }
    // Back button from the project: put everything back
    const onShow = (e) => { if (e.persisted) resetToRest() }
    window.addEventListener('scroll', follow, { passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.removeEventListener('scroll', follow)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pageshow', onShow)
      document.documentElement.style.overflow = ''
    }
  }, [mounted, resetToRest])

  // Hover: up out of the card's image
  const enter = useCallback(() => {
    if (busy.current) return entering.current
    const state = getState()
    if (state === 'out' && entering.current) return entering.current
    if (state !== 'rest' && state !== 'out') return null
    const g = state === 'rest' ? remeasure() : geo.current
    if (state === 'rest') objectRef.current.style.transform = g.rest
    setState('out')
    cb.current.hooks.enter?.(g)
    const frames = g.lift ? [{ transform: g.lift, offset: 0.3 }, g.box] : [g.box]
    entering.current = animateTo(objectRef.current, frames, {
      duration: g.enterDuration || 950,
      easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)',
    })
    return entering.current
  }, [remeasure, setState])

  const leave = useCallback(async () => {
    if (busy.current || getState() !== 'out') return
    entering.current = null
    const g = geo.current
    cb.current.hooks.leave?.(g)
    const frames = g.lift ? [{ transform: g.lift, offset: 0.65 }, g.rest] : [g.rest]
    const done = await animateTo(objectRef.current, frames, {
      duration: g.leaveDuration || 700,
      easing: 'cubic-bezier(0.5, 0, 0.3, 1)',
    })
    if (done && !busy.current && !entering.current && !hovering.current) setState('rest')
  }, [setState])

  // First click: out of the card and into the middle of the screen
  const focus = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    if (getState() === 'rest') { busy.current = false; await enter(); busy.current = true }
    else if (entering.current) await entering.current
    const g = remeasure()
    document.documentElement.style.overflow = 'hidden'
    setState('focus')
    cb.current.hooks.focus?.(g)
    await animateTo(objectRef.current, [{ transform: g.pop, offset: 0.45 }, g.screen], {
      duration: 1000,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    })
    await cb.current.hooks.afterFocus?.(g)
    busy.current = false
    openBtnRef.current?.focus({ preventScroll: true })
  }, [enter, remeasure, setState])

  // Back into the card (Esc, backdrop or close button)
  const unfocus = useCallback(async () => {
    if (busy.current || getState() !== 'focus') return
    busy.current = true
    const g = geo.current
    await cb.current.hooks.beforeUnfocus?.(g)
    setState('out')
    document.documentElement.style.overflow = ''
    await animateTo(objectRef.current, [{ transform: g.pop, offset: 0.55 }, g.box], {
      duration: 850,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    })
    busy.current = false
    entering.current = Promise.resolve(true)
    if (!hovering.current) leave()
  }, [leave, setState])

  // Second click: the project's own send-off
  const open = useCallback(async () => {
    if (busy.current || getState() !== 'focus') return
    busy.current = true
    setState('open')
    // A project with nowhere to go can replay its animation and stay in focus
    if ((await cb.current.onOpen(geo.current)) === 'stay') {
      setState('focus')
      busy.current = false
      openBtnRef.current?.focus({ preventScroll: true })
    }
  }, [setState])

  const activate = useCallback(() => {
    if (href && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.location.assign(href)
      return
    }
    if (getState() === 'focus') open()
    else focus()
  }, [focus, open, href])

  useEffect(() => {
    if (launchRef) launchRef.current = activate
  }, [launchRef, activate])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') unfocus() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [unfocus])

  const panelProps = {
    ref: panelRef,
    href,
    'data-panel': 'rest',
    // Without a link the card is a plain button
    ...(href ? {} : {
      role: 'button',
      tabIndex: 0,
      onKeyDown: (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        activate()
      },
    }),
    onPointerEnter: () => { hovering.current = true; enter() },
    onPointerLeave: () => { hovering.current = false; leave() },
    onFocus: enter,
    onBlur: () => { if (!hovering.current) leave() },
    onClick: (e) => {
      if (!plainClick(e)) return
      e.preventDefault()
      activate()
    },
  }

  return { panelRef, panelProps, stageRef, objectRef, openBtnRef, geo, mounted, setState, open, unfocus }
}

// The full-screen stage: backdrop, the object, and the focus-mode controls
export function ShowcaseStage({ sc, label, action, closeLabel, style, overlay, children }) {
  if (!sc.mounted) return null
  return createPortal(
    <div
      ref={sc.stageRef}
      className={styles.stage}
      data-stage="rest"
      style={style}
      role="dialog"
      aria-modal="false"
      aria-label={label}
    >
      <div className={styles.backdrop} onClick={sc.unfocus} />
      <div ref={sc.objectRef} className={styles.object} onClick={sc.open}>
        {children}
      </div>
      {overlay}
      <div className={styles.caption}>
        <button ref={sc.openBtnRef} type="button" className={styles.openButton} onClick={sc.open}>
          {action}
        </button>
      </div>
      <button type="button" className={styles.close} onClick={sc.unfocus} aria-label={closeLabel}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>,
    document.body
  )
}
