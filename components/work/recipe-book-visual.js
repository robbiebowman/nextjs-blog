import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import styles from './recipe-book.module.css'
import showcase from './showcase.module.css'
import { ShowcaseStage, animateTo, s3, sleep, useShowcase } from './showcase'

/*
 * Family recipe book card.
 *   Hover:        the book lifts, turns to show its spine, and the cover
 *                 eases open a little.
 *   First click:  the book comes to the middle of the screen, falls open and
 *                 riffles through to the lemon roast chicken.
 *   Second click: we lean into the page as it fades to GitHub, and go to the repo.
 * The pages are the book's own, rendered from its PDF.
 */

const BOOK_W = 740 / 1110 // width : height of the cover board
const BOOK_D = 0.06 // depth : height
const PAGE_RATIO = 5.5 / 8.5 // trimmed page, width : height
const DIR = '/images/work/recipe-book'

// Leaves turned on the way to the recipe: [front, back]. The last one's back is
// the illustration facing the recipe.
const LEAVES = [[1, 2], [5, 6], [11, 12], [15, 16], [19, 20], [23, 24]]
const RIGHT_PAGE = 25
const page = (n) => `${DIR}/page-${String(n).padStart(2, '0')}.jpg`

export default function RecipeBookVisual({ project, launchRef, priority }) {
  const imgRef = useRef(null)
  const coverRef = useRef(null)
  const leafRefs = useRef([])
  const [armed, setArmed] = useState(false)
  const [launch, setLaunch] = useState(false)
  const launchBgRef = useRef(null)

  const anchor = () => {
    const r = imgRef.current.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }

  const closeAll = (g, duration) => {
    const ease = 'cubic-bezier(0.45, 0, 0.25, 1)'
    const leaves = leafRefs.current.map((el, i) =>
      animateTo(el, [g.leafRight[i]], { duration, delay: (LEAVES.length - 1 - i) * 40, easing: ease })
    )
    return Promise.all([...leaves, animateTo(coverRef.current, [g.coverClosed], { duration, delay: 160, easing: ease })])
  }

  const sc = useShowcase({
    href: project.href,
    launchRef,
    anchor,
    measure: () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const img = imgRef.current.getBoundingClientRect()
      const panel = sc.panelRef.current.getBoundingClientRect()
      const { x: ax, y: ay } = anchor()

      // Built at the focus size, where the open spread (about two covers wide) must fit
      const H = Math.min(vh * 0.66, (vw * 0.9) / (BOOK_W * 2), 640)
      const W = H * BOOK_W
      const D = H * BOOK_D
      const c = Math.max(2, H * 0.008) // board thickness
      const ph = H * 0.97
      const pw = ph * PAGE_RATIO
      const pl = H * 0.008
      const pt = (H - ph) / 2
      const bd = D - 2 * c // depth of the page block

      const kRest = img.height / H
      const kBox = kRest * 0.94
      const toScreen = [vw / 2 - ax, vh * 0.47 - ay]
      const toBox = [panel.left + panel.width / 2 - ax, panel.top + panel.height / 2 - ay]

      const st = sc.stageRef.current.style
      st.setProperty('--c', `${c}px`)
      st.setProperty('--pw', `${pw}px`)
      st.setProperty('--ph', `${ph}px`)
      st.setProperty('--pl', `${pl}px`)
      st.setProperty('--pt', `${pt}px`)
      st.setProperty('--bd', `${bd}px`)

      const n = LEAVES.length
      const screenBase = `translate3d(${toScreen[0]}px, ${toScreen[1]}px, 0px) rotateX(24deg)`
      return {
        W, H, D,
        enterDuration: 800,
        leaveDuration: 600,
        // Flat over the card's cover image, its front flush with it
        rest: `${s3(kRest)} translateZ(${-D / 2}px)`,
        box: `translate3d(${toBox[0]}px, ${toBox[1] - img.height * 0.01}px, ${H * kBox * 0.08}px) ${s3(kBox)} translateZ(${-D / 2}px) rotateY(-24deg) rotateX(12deg) rotateZ(1.5deg)`,
        pop: `translate3d(${toBox[0] + (toScreen[0] - toBox[0]) * 0.45}px, ${toBox[1] + (toScreen[1] - toBox[1]) * 0.45 - vh * 0.06}px, ${H * 0.3}px) ${s3((kBox + 1) / 2)} rotateY(-20deg) rotateX(22deg) rotateZ(-3deg)`,
        screen: `${screenBase} rotateY(-8deg) rotateZ(-4deg)`,
        // Open, with the spine in the middle of the screen
        screenOpen: `${screenBase} rotateY(0deg) rotateZ(-2deg) translateX(${W / 2}px)`,
        lean: `translate3d(${vw / 2 - ax}px, ${vh / 2 - ay}px, 0px) rotateX(6deg) rotateY(0deg) rotateZ(0deg) translateX(${W / 2 - pl - pw / 2}px) translateZ(${H * 0.75}px)`,
        coverClosed: `translateZ(${D / 2}px)`,
        coverPeek: `translateZ(${D / 2}px) rotateY(-34deg)`,
        coverOpen: `translateZ(${-D / 2 + c}px) rotateY(-180deg)`,
        // Leaves stack down from the top of the block; turned, they stack up on the left
        leafRight: LEAVES.map((_, i) => `translateZ(${D / 2 - c - 0.5 - i * 0.5}px)`),
        leafLeft: LEAVES.map((_, i) => `translateZ(${-D / 2 + c + 1 + i * 0.5}px) rotateY(-180deg)`),
        leafLift: H * 0.06,
        n,
      }
    },
    reset: (g) => {
      coverRef.current.style.transform = g.coverClosed
      leafRefs.current.forEach((el, i) => { el.style.transform = g.leafRight[i] })
      setLaunch(false)
    },
    hooks: {
      enter: (g) => {
        setArmed(true)
        animateTo(coverRef.current, [g.coverPeek], { duration: 700, delay: 250, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' })
      },
      leave: (g) => {
        animateTo(coverRef.current, [g.coverClosed], { duration: 450, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' })
      },
      focus: (g) => {
        animateTo(coverRef.current, [g.coverClosed], { duration: 500, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' })
      },
      // Fall open, then riffle through to the recipe
      afterFocus: async (g) => {
        const ease = 'cubic-bezier(0.45, 0, 0.25, 1)'
        animateTo(sc.objectRef.current, [g.screenOpen], { duration: 1000, easing: ease })
        animateTo(coverRef.current, [
          { transform: `translateZ(${g.D / 2 + g.leafLift}px) rotateY(-90deg)`, offset: 0.5 },
          g.coverOpen,
        ], { duration: 950, easing: ease })
        await sleep(520)
        const turns = leafRefs.current.map((el, i) =>
          animateTo(el, [
            { transform: `translateZ(${g.leafLift * (1 - i * 0.08)}px) rotateY(-92deg)`, offset: 0.45 },
            g.leafLeft[i],
          ], { duration: 640 + i * 40, delay: i * 120, easing: 'cubic-bezier(0.35, 0, 0.25, 1)' })
        )
        await Promise.all(turns)
      },
      beforeUnfocus: async (g) => {
        animateTo(sc.objectRef.current, [g.screen], { duration: 700, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' })
        await closeAll(g, 560)
      },
    },
    // Second click: lean into the recipe while the page fades to GitHub
    onOpen: async (g) => {
      sc.setState('launch')
      setLaunch(true)
      await animateTo(sc.objectRef.current, [g.lean], { duration: 1100, easing: 'cubic-bezier(0.5, 0, 0.5, 1)' })
    },
  })

  const onLaunchBg = (el) => {
    launchBgRef.current = el
    if (!el || el.dataset.started) return
    el.dataset.started = '1'
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
    el.style.background = dark ? '#0d1117' : '#ffffff'
    el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 1150, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => window.location.assign(project.href), () => {})
  }

  const bg = (n) => (armed ? { backgroundImage: `url(${page(n)})` } : undefined)

  return (
    <>
      <a
        {...sc.panelProps}
        className={styles.panel}
        style={{ backgroundColor: project.panel }}
        aria-label={`${project.title}: open the book`}
      >
        <Image
          ref={imgRef}
          src={project.image}
          width={project.width}
          height={project.height}
          alt={`${project.title} cover`}
          sizes="(max-width: 760px) 60vw, 25vw"
          priority={priority}
          className={styles.cover}
        />
        <Image
          src={project.restImage}
          width={962}
          height={1332}
          alt=""
          aria-hidden="true"
          sizes="(max-width: 760px) 70vw, 30vw"
          priority={priority}
          className={styles.rest}
        />
      </a>
      <ShowcaseStage sc={sc} label={`${project.title}`} action="See the source on GitHub" closeLabel="Close the book">
        <div className={`${styles.book} ${showcase.bob}`}>
          <div className={styles.shadow} />
          <div className={styles.backBoard} />
          <div className={styles.spine} />
          <div className={styles.foreEdge} />
          <div className={styles.topEdge} />
          <div className={styles.bottomEdge} />
          <div className={`${styles.page} ${styles.rightPage}`} style={bg(RIGHT_PAGE)} />
          {LEAVES.map(([front, back], i) => (
            <div key={front} ref={(el) => { leafRefs.current[i] = el }} className={styles.leaf} style={{ zIndex: LEAVES.length - i }}>
              <div className={`${styles.page} ${styles.leafFront}`} style={bg(front)} />
              <div className={`${styles.page} ${styles.leafBack}`} style={bg(back)} />
            </div>
          ))}
          <div ref={coverRef} className={styles.frontBoard}>
            <div className={styles.coverFace} style={{ backgroundImage: `url(${project.image})` }} />
            <div className={styles.endpaper} />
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
