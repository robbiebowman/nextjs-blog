import { createHash, timingSafeEqual } from 'crypto'
import { MAX_QUESTION_LENGTH } from '../../lib/twenty-questions'
import { nextQuestion } from '../../lib/twenty-questions-player'
import { refereeAnswer, refereeOpening } from '../../lib/twenty-questions-referee'
import { DEFAULT_REFEREE, MAX_TURNS, MODELS, REFEREE_EFFORT, validEffort, validModel } from '../../lib/twenty-questions-models'

/*
 * Watch an AI play: the visitor picks the secret and the model, and the page
 * asks for one turn at a time. A chat model (the referee) answers, not the
 * Decisions API the daily game uses. Every turn costs two model calls, so all
 * of it is behind TWENTY_QUESTIONS_AI_PASSWORD; with that unset, it's off.
 *
 * POST { action: 'check', password }                                   → { ok: true }
 * POST { action: 'start', password, thing, referee }                   → { kind }
 * POST { action: 'step', password, thing, referee, model, effort, kind, turns } → { q, answer, choice, close, guessed, open, servedBy }
 */

// A turn at high effort can think for a while
export const config = { maxDuration: 60 }

const digest = (s) => createHash('sha256').update(String(s)).digest()

function passwordOk(given) {
  const expected = process.env.TWENTY_QUESTIONS_AI_PASSWORD
  if (!expected || typeof given !== 'string' || !given) return false
  return timingSafeEqual(digest(given), digest(expected))
}

const cleanThing = (t) => String(t || '').trim().replace(/\s+/g, ' ')

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'POST only' })
  }
  res.setHeader('Cache-Control', 'no-store')
  if (!process.env.TWENTY_QUESTIONS_AI_PASSWORD) return res.status(503).json({ error: 'This isn’t switched on.' })

  const { action, password, thing, model, effort = '', kind, turns, referee = DEFAULT_REFEREE } = req.body || {}
  if (!passwordOk(password)) return res.status(401).json({ error: 'Wrong password.' })

  try {
    if (action === 'check') return res.status(200).json({ ok: true })

    const secret = cleanThing(thing)
    if (!secret || secret.length > 60) return res.status(400).json({ error: 'Choose a secret thing of up to 60 characters.' })

    if (!MODELS.some((m) => m.id === referee)) return res.status(400).json({ error: 'Choose a model to answer.' })

    if (action === 'start') return res.status(200).json({ kind: await refereeOpening(referee, REFEREE_EFFORT, secret) })

    if (action === 'step') {
      if (!validModel(model)) return res.status(400).json({ error: 'That isn’t a model name.' })
      if (!validEffort(model, effort)) return res.status(400).json({ error: 'That model can’t think at that level.' })
      if (typeof kind !== 'string' || !kind || !Array.isArray(turns)) return res.status(400).json({ error: 'Start a game first.' })
      if (turns.length >= MAX_TURNS) return res.status(400).json({ error: `That’s ${MAX_TURNS} questions: the game is over.` })
      const history = turns.map((t) => ({
        q: String(t?.q || '').slice(0, MAX_QUESTION_LENGTH),
        answer: String(t?.answer || '').slice(0, 60),
        close: !!t?.close,
        open: !!t?.open,
      }))
      const { question, servedBy } = await nextQuestion(model, effort, String(kind).slice(0, 20), history)
      const r = await refereeAnswer(referee, REFEREE_EFFORT, secret, question)
      const guessed = !!r.guessed
      return res.status(200).json({
        q: question,
        answer: guessed && !r.choice ? 'Yes' : r.answer,
        choice: !!r.choice,
        close: !!r.close,
        guessed,
        open: !!r.open,
        servedBy,
      })
    }

    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    console.error(e)
    return res.status(502).json({ error: 'Something went wrong asking the models. Try again in a moment.' })
  }
}
