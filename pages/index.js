import Head from 'next/head'
import Link from 'next/link'
import Image from 'next/image'
import { useRef } from 'react'
import Layout, { siteTitle } from '../components/layout'
import Cloudscape from '../components/cloudscape'
import LabhairtVisual from '../components/work/labhairt-visual'
import RecipeBookVisual from '../components/work/recipe-book-visual'
import PsycleVisual from '../components/work/psycle-visual'
import WeddingVisual from '../components/work/wedding-visual'
import styles from '../styles/home.module.css'

const work = [
  {
    title: 'Labhairt',
    blurb: 'Audio language lessons, written and voiced on demand, with pauses left for you to answer out loud.',
    stack: ['Next.js', 'Supabase', 'LLMs', 'Speech synthesis'],
    href: 'https://language-tutor-coral.vercel.app',
    linkLabel: 'Visit',
    // The screenshot with the 3D case baked in at its rest pose
    image: '/images/work/labhairt-rest.jpg',
    width: 1440,
    height: 900,
    panel: '#ddd3bb',
    variant: 'screen',
    span: 'wide',
    interactive: 'labhairt',
  },
  {
    title: 'Family recipe book',
    blurb: "My family's recipes, typeset in LaTeX and printed as a 5.5 × 8.5 inch hardcover.",
    stack: ['LaTeX', 'Print design'],
    href: 'https://github.com/robbiebowman/recipe-book',
    linkLabel: 'Source',
    image: '/images/work/recipe-book-cover.jpg',
    restImage: '/images/work/recipe-book-rest.png',
    width: 740,
    height: 1110,
    panel: '#e4dac6',
    variant: 'book',
    span: 'narrow',
    interactive: 'recipe',
  },
  {
    title: 'Psycle Counter',
    blurb: 'Counts the boxes on a pallet from one photo using SAM3 segmentation, and shows its working layer by layer.',
    stack: ['Python', 'SAM3', 'FastAPI'],
    image: '/images/work/psycle-counter-rest.jpg',
    emptyImage: '/images/work/psycle-counter-empty.jpg',
    width: 1364,
    height: 1231,
    href: 'https://github.com/robbiebowman/psycle-counter',
    linkLabel: 'Source',
    panel: '#1c2040',
    variant: 'screen',
    span: 'narrow',
    interactive: 'psycle',
  },
  {
    title: 'Our wedding website',
    blurb: 'Invitations, RSVP codes, schedule and travel guides for our wedding at Château de Paraza.',
    stack: ['Next.js', 'Supabase', 'Drizzle'],
    href: 'https://wedding-site-five-ruby.vercel.app',
    linkLabel: 'Visit',
    image: '/images/work/wedding.jpg',
    restImage: '/images/work/wedding-rest.webp',
    width: 1440,
    height: 900,
    panel: '#d5dcc6',
    variant: 'screen',
    span: 'wide',
    interactive: 'wedding',
  },
]

const games = [
  { title: 'Twenty Questions', blurb: 'Something new every day. Yes or no?', href: '/twenty-questions' },
  { title: 'One-Shot Wordle', blurb: 'One clue, exactly one answer.', href: '/one-shot-wordle' },
  { title: 'Daily Mini Crossword', blurb: 'A 5×5 with LLM-written clues.', href: '/crossword/daily' },
  { title: 'Taxonomystery', blurb: 'Guess the article from its categories.', href: 'https://www.taxonomystery.com' },
  { title: 'Alternate Reality Movies', blurb: 'One letter changed, a whole new plot.', href: '/alternate-reality-movies' },
  { title: 'Chess positions', blurb: 'Which side does Stockfish favour?', href: '/chess' },
  { title: 'Wordle solver', blurb: 'The guess that rules out the most.', href: '/wordle' },
]

const tools = [
  { title: 'Full Tab', blurb: 'Make any video fill the whole browser tab.', href: '/full-tab' },
  { title: 'Sound Out', blurb: 'Only the tab you are on plays sound.', href: '/sound-out' },
  { title: 'Tireless Assistant', blurb: 'A Slack bot that summarises what you missed.', href: '/tireless-assistant' },
]

function ArrowIcon() {
  return (
    <svg className={styles.arrow} width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M4 10L10 4M5 4h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const interactiveVisuals = { labhairt: LabhairtVisual, recipe: RecipeBookVisual, psycle: PsycleVisual, wedding: WeddingVisual }

function WorkCard({ project, priority }) {
  const launchRef = useRef(null)
  const Interactive = interactiveVisuals[project.interactive]

  // The card's link plays the project's interaction instead of jumping straight there
  const onLinkClick = (e) => {
    if (!launchRef.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    launchRef.current()
  }

  const visual = Interactive ? (
    <Interactive project={project} launchRef={launchRef} priority={priority} />
  ) : (
    <div className={`${styles.panel} ${styles[project.variant]}`} style={{ backgroundColor: project.panel }}>
      <Image
        src={project.image}
        width={project.width}
        height={project.height}
        alt={`${project.title} screenshot`}
        sizes="(max-width: 760px) 100vw, 60vw"
        priority={priority}
        className={styles.shot}
      />
    </div>
  )

  return (
    <article className={`${styles.card} ${styles[project.span]}`}>
      {project.href && !Interactive ? (
        <a href={project.href} className={styles.visualLink} tabIndex={-1} aria-hidden="true">{visual}</a>
      ) : visual}
      <div className={styles.cardText}>
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{project.title}</h3>
          {project.href && (
            <a href={project.href} className={styles.cardLink} onClick={onLinkClick}>
              {project.linkLabel}<ArrowIcon />
            </a>
          )}
        </div>
        <p className={styles.cardBlurb}>{project.blurb}</p>
        <ul className={styles.stack} aria-label="Built with">
          {project.stack.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </div>
    </article>
  )
}

function SmallList({ items }) {
  return (
    <ul className={styles.smallList}>
      {items.map((item) => {
        const external = item.href.startsWith('http')
        const inner = (
          <>
            <span className={styles.smallTitle}>{item.title}</span>
            <span className={styles.smallBlurb}>{item.blurb}</span>
          </>
        )
        return (
          <li key={item.title}>
            {external
              ? <a href={item.href} className={styles.smallItem}>{inner}</a>
              : <Link href={item.href} className={styles.smallItem}>{inner}</Link>}
          </li>
        )
      })}
    </ul>
  )
}

// Glide down to the work rather than jumping (straight there if motion is reduced)
function scrollToWork(e) {
  const target = document.getElementById('work')
  if (!target) return
  e.preventDefault()
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  history.replaceState(null, '', '#work')
}

export default function Home() {
  return (
    <Layout home>
      <Head>
        <title>{siteTitle}</title>
        <meta name="description" content="Conductor of robot minds. Things I've built: Labhairt, a recipe book, Psycle Counter, a wedding website and some little games." />
      </Head>

      <Cloudscape className={styles.sky} />

      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <h1 className={styles.headline}>
            Conductor of robot{' '}<br className={styles.wideBreak} />
            minds
          </h1>
          <a href="#work" className={styles.scrollCue} onClick={scrollToWork}>
            See work
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 2v10M3 8l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        </div>
        <span id="sky-sentinel" className={styles.sentinel} aria-hidden="true" />
      </section>

      <div className={styles.content}>
      <section id="work" className={styles.section} aria-labelledby="work-heading">
        <h2 id="work-heading" className={styles.label}>Selected work</h2>
        <div className={styles.grid}>
          {work.map((p, i) => <WorkCard key={p.title} project={p} priority={i < 2} />)}
        </div>
      </section>

      <section id="games" className={`${styles.section} ${styles.extras}`}>
        <div className={styles.glassPanel}>
          <h2 className={styles.panelLabel}>Little games</h2>
          <SmallList items={games} />
        </div>
        <div className={styles.glassPanel}>
          <h2 className={styles.panelLabel}>Extensions &amp; bots</h2>
          <SmallList items={tools} />
        </div>
      </section>
      </div>
    </Layout>
  )
}
