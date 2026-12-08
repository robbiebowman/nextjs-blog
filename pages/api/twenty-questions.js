import { randomThing } from '../../lib/twenty-questions-things'
import { ask, KINDS, MAX_QUESTION_LENGTH, MAX_QUESTIONS, openingAnswer, seal, unseal } from '../../lib/twenty-questions'
import { suggest } from '../../lib/twenty-questions-hints'
import { dailyThing, puzzleNumber } from '../../lib/twenty-questions-daily'
import { CLUES } from '../../lib/twenty-questions-clues'
import dailyKinds from '../../data/twenty-questions/daily-kinds.json'

const DAY = 86400000

// The player's own date, so the puzzle changes at their midnight; but no
// further from the server's than a time zone can be, so tomorrow's can't be
// fetched early
function playableDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return false
  const t = Date.parse(`${iso}T00:00:00Z`)
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
  return Math.abs(t - today) <= DAY && puzzleNumber(iso) != null
}

// POST { action: 'new' }                       → { token, kind }
// POST { action: 'new', daily: '2026-12-08' }  → { token, kind, number }  (that day's puzzle)
// POST { action: 'ask', token, question }      → { answer, guessed, close, open, thing? }
// POST { action: 'reveal', token }             → { thing }
// POST { action: 'clue', token }               → { clue }  (a cryptic one, for the last guess)
// POST { action: 'hint', kind, turns }         → { question }  (no token: it never sees the secret)
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'POST only' })
  }
  const { action, token, question, kind, turns, daily } = req.body || {}
  res.setHeader('Cache-Control', 'no-store')

  try {
    if (action === 'new' && daily) {
      if (!playableDate(daily)) return res.status(400).json({ error: 'That puzzle isn’t available.' })
      const thing = dailyThing(daily)
      return res.status(200).json({
        token: seal(thing),
        kind: dailyKinds[thing] || (await openingAnswer(thing)),
        number: puzzleNumber(daily),
      })
    }

    if (action === 'new') {
      const thing = randomThing()
      return res.status(200).json({ token: seal(thing), kind: await openingAnswer(thing) })
    }

    if (action === 'hint') {
      if (!KINDS.includes(kind) || !Array.isArray(turns) || turns.length >= MAX_QUESTIONS) {
        return res.status(400).json({ error: 'No clue for that game.' })
      }
      const history = turns.map((t) => ({
        q: String(t?.q || '').slice(0, MAX_QUESTION_LENGTH),
        answer: String(t?.answer || '').slice(0, 60),
      }))
      return res.status(200).json({ question: await suggest(kind, history) })
    }

    const thing = unseal(token)
    if (!thing) return res.status(400).json({ error: 'That game has expired. Start a new one.' })

    if (action === 'reveal') return res.status(200).json({ thing })
    if (action === 'clue') return res.status(200).json({ clue: CLUES[thing] || null })

    if (action === 'ask') {
      const q = String(question || '').trim().replace(/\s+/g, ' ')
      if (!q) return res.status(400).json({ error: 'Ask a question first.' })
      if (q.length > MAX_QUESTION_LENGTH) return res.status(400).json({ error: 'Keep it shorter than that.' })
      const { p, ...result } = await ask(thing, q)
      return res.status(200).json({ ...result, ...(result.guessed ? { thing } : {}) })
    }

    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    console.error(e)
    return res.status(502).json({ error: 'The oracle is thinking too hard. Try again in a moment.' })
  }
}
