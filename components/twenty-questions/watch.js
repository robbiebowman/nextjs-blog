import { useEffect, useRef, useState } from 'react'
import styles from './twenty-questions.module.css'
import { DEFAULT_EFFORT, DEFAULT_REFEREE, effortsFor, MAX_TURNS, MODELS } from '../../lib/twenty-questions-models'

const TARGET = 20
const PASSWORD = 'twenty-questions-ai-password'
const SETUP = 'twenty-questions-ai-setup'
const OTHER = 'other'
const OPENING = 'Is it animal, vegetable, mineral or other?'

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const answerClass = { Yes: 'yes', Usually: 'usually', Sometimes: 'sometimes', Rarely: 'rarely', No: 'no', Depends: 'unclear', 'Not sure': 'unclear' }
const labelFor = (id) => MODELS.find((m) => m.id === id)?.label || id
const EFFORT_LABELS = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' }

class Unauthorised extends Error {}

async function call(body) {
  const res = await fetch('/api/twenty-questions-ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) throw new Unauthorised(data.error || 'Wrong password.')
  if (!res.ok) throw new Error(data.error || 'Something went wrong.')
  return data
}

export default function WatchAI() {
  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [thing, setThing] = useState('')
  const [choice, setChoice] = useState(MODELS[0].id)
  const [custom, setCustom] = useState('')
  const [effort, setEffort] = useState(DEFAULT_EFFORT)
  const [referee, setReferee] = useState(DEFAULT_REFEREE)
  // game: { thing, model, effort, referee, kind, turns: [{ q, answer, choice, close, open, won, servedBy }], status: 'playing'|'won'|'lost' }
  const [game, setGame] = useState(null)
  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const stop = useRef(false)

  const model = choice === OTHER ? custom.trim() : choice
  const efforts = effortsFor(model)
  // A level the newly chosen model doesn't have drops to the default
  useEffect(() => {
    if (effort && !efforts.includes(effort)) setEffort(DEFAULT_EFFORT)
  }, [model])

  // The password lasts as long as the tab; the last secret and model, longer
  useEffect(() => {
    const saved = sessionStorage.getItem(PASSWORD)
    if (saved) {
      setPassword(saved)
      setUnlocked(true)
    }
    try {
      const setup = JSON.parse(localStorage.getItem(SETUP))
      if (setup) {
        setThing(setup.thing || '')
        if (typeof setup.effort === 'string') setEffort(setup.effort)
        if (MODELS.some((m) => m.id === setup.referee)) setReferee(setup.referee)
        if (MODELS.some((m) => m.id === setup.model)) setChoice(setup.model)
        else if (setup.model) {
          setChoice(OTHER)
          setCustom(setup.model)
        }
      }
    } catch {}
    return () => {
      stop.current = true
    }
  }, [])

  function lock(message) {
    sessionStorage.removeItem(PASSWORD)
    stop.current = true
    setUnlocked(false)
    setRunning(false)
    setError(message)
  }

  async function unlock(e) {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      await call({ action: 'check', password })
      sessionStorage.setItem(PASSWORD, password)
      setUnlocked(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // One turn at a time, so the page shows each question as it comes
  async function play(from) {
    let g = from
    stop.current = false
    setRunning(true)
    setError(null)
    try {
      while (!stop.current && g.status === 'playing') {
        const r = await call({ action: 'step', password, thing: g.thing, referee: g.referee, model: g.model, effort: g.effort, kind: g.kind, turns: g.turns })
        if (stop.current) break
        const turns = [...g.turns, { q: r.q, answer: r.answer, choice: r.choice, close: r.close, open: r.open, won: r.guessed, servedBy: r.servedBy }]
        g = { ...g, turns, status: r.guessed ? 'won' : turns.length >= MAX_TURNS ? 'lost' : 'playing' }
        setGame(g)
      }
    } catch (err) {
      if (err instanceof Unauthorised) return lock(err.message)
      setError(err.message)
    } finally {
      setRunning(false)
    }
  }

  async function start(e) {
    e.preventDefault()
    const secret = thing.trim()
    if (!secret || !model || busy) return
    localStorage.setItem(SETUP, JSON.stringify({ thing: secret, model, effort, referee }))
    setBusy(true)
    setError(null)
    try {
      const { kind } = await call({ action: 'start', password, thing: secret, referee })
      const g = { thing: secret, model, effort, referee, kind, turns: [], status: 'playing' }
      setGame(g)
      play(g)
    } catch (err) {
      if (err instanceof Unauthorised) return lock(err.message)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function pause() {
    stop.current = true
  }

  const used = game ? game.turns.length : 0
  const over = game && game.status !== 'playing'

  return (
    <div className={styles.game}>
      <header className={styles.header}>
        <h1>Watch an AI play</h1>
        <p>Choose a secret and a model, then watch it try to work out what it is. The model never sees the secret.</p>
      </header>

      {!unlocked && (
        <form className={styles.ask} onSubmit={unlock}>
          <input
            className={styles.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            disabled={busy}
          />
          <button className={styles.primary} type="submit" disabled={busy || !password}>
            Unlock
          </button>
        </form>
      )}

      {unlocked && !game && (
        <form onSubmit={start}>
          <div className={styles.ask}>
            <input
              className={styles.input}
              value={thing}
              onChange={(e) => setThing(e.target.value)}
              maxLength={60}
              placeholder="The secret, e.g. a penguin"
              aria-label="The secret thing"
              autoComplete="off"
              disabled={busy}
            />
          </div>
          <div className={styles.ask}>
            <select className={styles.input} value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Model" disabled={busy}>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              <option value={OTHER}>Another model…</option>
            </select>
            {choice === OTHER && (
              <input
                className={styles.input}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                maxLength={64}
                placeholder="Model ID, e.g. claude-opus-5"
                aria-label="Model ID"
                autoComplete="off"
                disabled={busy}
              />
            )}
          </div>
          <div className={styles.ask}>
            <select className={styles.input} value={effort} onChange={(e) => setEffort(e.target.value)} aria-label="Thinking" disabled={busy}>
              {efforts.map((e) => (
                <option key={e} value={e}>
                  Thinking: {EFFORT_LABELS[e]}
                </option>
              ))}
              <option value="">Thinking: model’s default</option>
            </select>
            <select className={styles.input} value={referee} onChange={(e) => setReferee(e.target.value)} aria-label="Answered by" disabled={busy}>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  Answered by {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.ask}>
            <button className={styles.primary} type="submit" disabled={busy || !thing.trim() || !model}>
              Start
            </button>
          </div>
        </form>
      )}

      {game && (
        <>
          <p className={styles.note}>
            <strong>{labelFor(game.model)}</strong>
            {game.effort ? ` (${EFFORT_LABELS[game.effort].toLowerCase()} thinking)` : ''} is guessing <strong>{game.thing}</strong>
            {game.referee && <span className={styles.via}> · answered by {labelFor(game.referee)}</span>}
          </p>

          <div className={styles.meter} aria-label={`${used} questions asked, of a target of ${TARGET}`}>
            {Array.from({ length: TARGET }, (_, i) => (
              <span key={i} className={`${styles.pip} ${i < used ? styles.pipUsed : ''} ${game.status === 'won' && i === used - 1 ? styles.pipWon : ''}`} />
            ))}
            <span className={`${styles.count} ${used >= TARGET ? styles.overtimeCount : ''}`}>
              {used >= TARGET ? `${TARGET} + ${used - TARGET}` : `${TARGET - used} left`}
            </span>
          </div>

          <ol className={styles.log} aria-live="polite">
            <li className={`${styles.turn} ${styles.opening}`}>
              <span className={styles.num}>0</span>
              <span className={styles.q}>{OPENING}</span>
              <span className={`${styles.answer} ${styles.kind}`}>{cap(game.kind)}</span>
            </li>
            {game.turns.map((t, i) => (
              <li key={i} className={`${styles.turn} ${t.won ? styles.wonTurn : ''} ${i >= TARGET ? styles.extra : ''}`}>
                <span className={styles.num}>{i + 1}</span>
                <span className={styles.q}>
                  {t.q}
                  {t.servedBy && !t.servedBy.startsWith(game.model) && <span className={styles.via}> (asked by {t.servedBy})</span>}
                </span>
                <span className={styles.answers}>
                  {t.close && <span className={styles.close}>Close!</span>}
                  {t.open && !t.won ? (
                    <span className={styles.answer}>Doesn’t count</span>
                  ) : (
                    <span className={`${styles.answer} ${t.choice ? styles.choice : ''} ${t.won ? styles.yes : t.choice ? '' : styles[answerClass[t.answer]] || ''}`}>
                      {t.answer || '?'}
                    </span>
                  )}
                </span>
              </li>
            ))}
            {running && (
              <li className={styles.turn}>
                <span className={styles.num}>{used + 1}</span>
                <span className={styles.q}>
                  <Thinking />
                </span>
              </li>
            )}
          </ol>

          {error && <p className={styles.error}>{error}</p>}

          {!over && (
            <div className={styles.links}>
              {running ? (
                <button type="button" className={styles.giveUp} onClick={pause}>
                  Pause
                </button>
              ) : (
                <button type="button" className={styles.primary} onClick={() => play(game)}>
                  {used ? 'Carry on' : 'Start'}
                </button>
              )}
              {!running && (
                <button type="button" className={styles.giveUp} onClick={() => setGame(null)}>
                  New game
                </button>
              )}
            </div>
          )}

          {over && (
            <div className={`${styles.result} ${game.status === 'won' ? styles.resultWon : ''}`}>
              <p className={styles.resultHead}>
                {game.status === 'won' ? `Got it in ${used}!` : `No luck in ${MAX_TURNS} questions.`}
              </p>
              <button type="button" className={styles.primary} onClick={() => setGame(null)}>
                New game
              </button>
            </div>
          )}
        </>
      )}

      {error && !game && <p className={styles.error}>{error}</p>}
    </div>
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
