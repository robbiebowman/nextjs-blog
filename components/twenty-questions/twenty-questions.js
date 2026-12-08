import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import styles from './twenty-questions.module.css'

const MAX = 20
const HINTS = 3
const STORE = { daily: 'twenty-questions-daily', unlimited: 'twenty-questions' }
const STATS = 'twenty-questions-stats'
const OPENING = 'Is it animal, vegetable, mineral or other?'
const STARTERS = ['Is it alive?', 'Is it bigger or smaller than a loaf of bread?', 'Would you find it indoors or outdoors?', 'Is it real or made up?']

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const answerClass = { Yes: 'yes', Usually: 'usually', Sometimes: 'sometimes', Rarely: 'rarely', No: 'no' }

// The player's own date, so the puzzle turns over at their midnight
function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function dayBefore(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return localDate(new Date(y, m - 1, d - 1))
}
const prettyDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function readStats() {
  try {
    return { played: 0, won: 0, within: 0, streak: 0, best: 0, last: null, ...JSON.parse(localStorage.getItem(STATS)) }
  } catch {
    return { played: 0, won: 0, within: 0, streak: 0, best: 0, last: null }
  }
}

// A finished daily game, once, into the running stats
function recordDaily(game) {
  const stats = readStats()
  if (stats.last === game.date) return stats
  const won = game.status === 'won'
  const streak = won ? (stats.last === dayBefore(game.date) && stats.streak > 0 ? stats.streak + 1 : 1) : 0
  const next = {
    played: stats.played + 1,
    won: stats.won + (won ? 1 : 0),
    within: (stats.within || 0) + (won && game.turns.length <= MAX ? 1 : 0),
    streak,
    best: Math.max(stats.best, streak),
    last: game.date,
  }
  localStorage.setItem(STATS, JSON.stringify(next))
  return next
}

// For showing off: how it went, in a line and rows of squares
function shareText(game) {
  const marks = game.turns.map((t) =>
    t.won ? '✅' : t.choice ? '🟦' : t.answer === 'Yes' || t.answer === 'Usually' ? '🟩' : t.answer === 'Sometimes' ? '🟨' : '🟥'
  )
  // Rows of five, but a lone square at the end joins the row before it
  const rows = []
  for (let i = 0; i < marks.length; i += 5) rows.push(marks.slice(i, i + 5))
  if (rows.length > 1 && rows[rows.length - 1].length === 1) rows[rows.length - 2].push(...rows.pop())
  const lines = rows.map((r) => r.join(''))
  const n = game.turns.length
  const brag =
    game.status === 'won'
      ? n === 1 ? 'Got it in ONE 🤯'
        : n <= 5 ? `Got it in ${n} 🤯`
        : n <= 12 ? `Got it in ${n} 🎯`
        : n <= MAX ? `Got it in ${n} 😅`
        : `Got it in ${n} · overtime${game.clue ? ' 🧩' : ''}`
      : `Gave up after ${n} 🏳️`
  const suggestions = game.hints ? ` · ${'💡'.repeat(game.hints)}` : ''
  return `Twenty Questions #${game.number}\n${brag}${suggestions}\n${lines.join('\n')}\n${location.origin}/twenty-questions`
}

async function call(body) {
  const res = await fetch('/api/twenty-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Something went wrong.')
  return data
}

export default function TwentyQuestions({ mode = 'unlimited' }) {
  const daily = mode === 'daily'
  // game: { token, kind, turns: [{ q, answer, close }], status: 'playing'|'won'|'gaveup', thing?, hints?,
  //         and for a daily game: date, number, and clue (fetched once twenty questions are used) }
  // Twenty is the target, not a wall: after it the game goes on into overtime
  const [game, setGame] = useState(null)
  const [question, setQuestion] = useState('')
  const [pending, setPending] = useState(null)
  const [note, setNote] = useState(null)
  const [error, setError] = useState(null)
  const [hinting, setHinting] = useState(false)
  const [stats, setStats] = useState(null)
  const input = useRef(null)

  const used = game ? game.turns.length : 0
  const over = game && game.status !== 'playing'
  const overtime = used >= MAX
  const hintsLeft = game ? HINTS - (game.hints || 0) : 0

  async function newGame() {
    setGame(null)
    setError(null)
    setNote(null)
    setQuestion('')
    try {
      if (daily) {
        const date = localDate()
        const { token, kind, number } = await call({ action: 'new', daily: date })
        setGame({ token, kind, number, date, turns: [], status: 'playing' })
      } else {
        const { token, kind } = await call({ action: 'new' })
        setGame({ token, kind, turns: [], status: 'playing' })
      }
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE[mode]))
      if (saved && saved.token && (!daily || saved.date === localDate())) return setGame(saved)
    } catch {}
    newGame()
  }, [])

  useEffect(() => {
    if (game) localStorage.setItem(STORE[mode], JSON.stringify(game))
  }, [game])

  useEffect(() => {
    if (daily && over) setStats(recordDaily(game))
  }, [daily, over])

  useEffect(() => {
    if (game && !over && !pending) input.current?.focus({ preventScroll: true })
  }, [game, over, pending])

  // Only the questions and answers so far go to the clue-giver, never the token
  async function hint() {
    if (hinting || pending || !game || over || hintsLeft <= 0) return
    setHinting(true)
    setError(null)
    setNote(null)
    try {
      const turns = game.turns.map(({ q, answer }) => ({ q, answer }))
      const { question: q } = await call({ action: 'hint', kind: game.kind, turns })
      setQuestion(q)
      setGame((g) => ({ ...g, hints: (g.hints || 0) + 1 }))
      input.current?.focus()
    } catch (e) {
      setError(e.message)
    } finally {
      setHinting(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    const q = question.trim()
    if (!q || pending || !game || over) return
    setPending(q)
    setNote(null)
    setError(null)
    try {
      const r = await call({ action: 'ask', token: game.token, question: q })
      if (r.open) {
        setNote(`“${q}” isn’t a yes-or-no or this-or-that question, so it doesn’t count. Try another.`)
        return
      }
      setQuestion('')
      setGame((g) => {
        const answer = r.guessed && !r.choice ? 'Yes' : r.answer
        const turns = [...g.turns, { q, answer, choice: !!r.choice, close: r.close, won: r.guessed }]
        if (r.guessed) return { ...g, turns, status: 'won', thing: r.thing }
        return { ...g, turns }
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setPending(null)
    }
  }

  // Into overtime on a daily puzzle: out comes the cryptic clue
  useEffect(() => {
    if (!daily || !overtime || over || game.clue !== undefined) return
    call({ action: 'clue', token: game.token })
      .then(({ clue }) => setGame((g) => ({ ...g, clue: clue || null })))
      .catch((e) => setError(e.message))
  }, [daily, overtime, over, game?.clue])

  // Out of questions or given up: find out what it was
  useEffect(() => {
    if (!game || game.thing || game.status !== 'gaveup') return
    call({ action: 'reveal', token: game.token })
      .then(({ thing }) => setGame((g) => ({ ...g, thing })))
      .catch((e) => setError(e.message))
  }, [game])

  return (
    <div className={styles.game}>
      <header className={styles.header}>
        <h1>Twenty Questions{daily && game?.number ? <span className={styles.number}> #{game.number}</span> : null}</h1>
        {daily && <p className={styles.date}>{prettyDate(game?.date || localDate())}</p>}
        <p>
          {daily ? 'I’m thinking of something new every day.' : 'I’m thinking of something.'} Ask me yes-or-no questions, or this-or-that ones (“Is it bigger or smaller than a
          car?”), and see if you can work out what it is in twenty. Every answer comes from OpenAI’s Decisions API, a
          model that can’t write a word: it only weighs up the answers it’s offered.
        </p>
      </header>

      <div className={styles.meter} aria-label={`${used} questions asked, of a target of ${MAX}`}>
        {Array.from({ length: MAX }, (_, i) => (
          <span key={i} className={`${styles.pip} ${i < used ? styles.pipUsed : ''} ${game?.status === 'won' && i === used - 1 ? styles.pipWon : ''}`} />
        ))}
        <span className={`${styles.count} ${overtime ? styles.overtimeCount : ''}`}>
          {overtime ? `${MAX} + ${used - MAX}` : `${MAX - used} left`}
        </span>
      </div>

      <ol className={styles.log} aria-live="polite">
        <li className={`${styles.turn} ${styles.opening}`}>
          <span className={styles.num}>0</span>
          <span className={styles.q}>{OPENING}</span>
          {game ? <span className={`${styles.answer} ${styles.kind}`}>{cap(game.kind)}</span> : <Thinking />}
        </li>
        {game?.turns.map((t, i) => (
          <li key={i} className={`${styles.turn} ${t.won ? styles.wonTurn : ''} ${i >= MAX ? styles.extra : ''}`}>
            <span className={styles.num}>{i + 1}</span>
            <span className={styles.q}>{t.q}</span>
            <span className={styles.answers}>
              {t.close && <span className={styles.close}>Close!</span>}
              <span className={`${styles.answer} ${t.choice ? styles.choice : ''} ${t.won ? styles.yes : t.choice ? '' : styles[answerClass[t.answer]] || ''}`}>
                {t.answer || '?'}
              </span>
            </span>
          </li>
        ))}
        {pending && (
          <li className={styles.turn}>
            <span className={styles.num}>{used + 1}</span>
            <span className={styles.q}>{pending}</span>
            <Thinking />
          </li>
        )}
      </ol>

      {error && <p className={styles.error}>{error}</p>}

      {overtime && !over && (daily ? game.clue !== null : true) && (
        <div className={styles.cryptic}>
          <p className={styles.crypticHead}>That’s twenty! Keep going: you’re into overtime{daily ? ', with a cryptic clue' : ''}</p>
          {daily && <p className={styles.crypticClue}>{game.clue ? `“${game.clue}”` : <Thinking />}</p>}
        </div>
      )}

      {game && !over && (
        <>
          <form className={styles.ask} onSubmit={submit}>
            <input
              ref={input}
              className={styles.input}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={160}
              placeholder={used === 0 ? 'Is it something you’d find in a kitchen?' : 'Ask yes or no, this or that, or make a guess'}
              aria-label="Your question"
              disabled={!!pending || hinting}
              autoComplete="off"
            />
            <button className={styles.primary} type="submit" disabled={!!pending || !question.trim()}>
              Ask
            </button>
          </form>
          {note && <p className={styles.note}>{note}</p>}
          {used === 0 && !pending && (
            <div className={styles.starters}>
              {STARTERS.map((s) => (
                <button key={s} type="button" className={styles.chip} onClick={() => { setQuestion(s); input.current?.focus() }}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className={styles.links}>
            <button type="button" className={styles.clue} onClick={hint} disabled={!!pending || hinting || hintsLeft <= 0}>
              {hinting ? (
                <>Thinking of a good question <Thinking /></>
              ) : hintsLeft > 0 ? (
                <>Give me a good question <span className={styles.hintsLeft}>{hintsLeft} left</span></>
              ) : (
                'No suggestions left'
              )}
            </button>
            {used > 0 && (
              <button type="button" className={styles.giveUp} onClick={() => setGame((g) => ({ ...g, status: 'gaveup' }))} disabled={!!pending || hinting}>
                Give up and show me
              </button>
            )}
          </div>
        </>
      )}

      {over && (
        <div className={`${styles.result} ${game.status === 'won' ? styles.resultWon : ''}`}>
          <p className={styles.resultHead}>
            {game.status === 'won'
              ? used === 1 ? 'First time. Are you a mind reader?' : used <= MAX ? `You got it in ${used}!` : `Got it in ${used}. Overtime counts!`
              : 'Fair enough.'}
          </p>
          <p className={styles.thing}>
            {game.thing ? <>The answer was <strong>{cap(game.thing)}</strong></> : <Thinking />}
          </p>
          {game.clue && <p className={styles.thing}>The clue was “{game.clue}”</p>}
          {daily ? (
            <DailyResult game={game} stats={stats} />
          ) : (
            <button type="button" className={styles.primary} onClick={newGame}>
              Play again
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function DailyResult({ game, stats }) {
  const [copied, setCopied] = useState(false)
  const [left, setLeft] = useState('')

  // Until the next puzzle, at the player's midnight
  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      const s = Math.max(0, Math.floor((next - now) / 1000))
      setLeft(`${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  async function share() {
    const text = shareText(game)
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {}
  }

  return (
    <>
      <pre className={styles.squares}>{shareText(game).split('\n').slice(2, -1).join('\n')}</pre>
      <button type="button" className={styles.primary} onClick={share}>
        {copied ? 'Copied!' : 'Share'}
      </button>
      {stats && (
        <dl className={styles.stats}>
          <div><dt>Played</dt><dd>{stats.played}</dd></div>
          <div><dt>Within 20</dt><dd>{stats.played ? Math.round(((stats.within || 0) / stats.played) * 100) : 0}%</dd></div>
          <div><dt>Streak</dt><dd>{stats.streak}</dd></div>
          <div><dt>Best</dt><dd>{stats.best}</dd></div>
        </dl>
      )}
      <p className={styles.next}>
        Next puzzle in <span>{left}</span>
        <br />
        <Link href="/twenty-questions/unlimited">Can’t wait? Play an unlimited game</Link>
      </p>
    </>
  )
}

function Thinking() {
  return (
    <span className={styles.thinking} aria-label="Thinking">
      <i />
      <i />
      <i />
    </span>
  )
}
