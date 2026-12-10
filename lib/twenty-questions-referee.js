import { complete } from './twenty-questions-llm'
import { ANSWERS, KINDS } from './twenty-questions'

/*
 * The referee for the watch-an-AI page: a chat model that knows the secret
 * and answers the player's questions, in place of the Decisions API that the
 * daily and unlimited games use. It replies in JSON, so its answers come back
 * in the same shape as ask() in twenty-questions.js.
 */

const LABELS = ANSWERS.map((a) => a.label)

const SYSTEM = `You are the referee in a game of twenty questions. You know the secret thing; the player is trying to work it out. Answer each question truthfully and precisely about the secret thing as it usually is, the way a knowledgeable, honest person would. Never reveal the secret except by confirming a correct guess.

Decide what kind of question it is ("form"):
- "yes_no": it can be answered yes or no.
- "either_or": it offers a few alternatives joined by "or" and asks which is true ("Is it bigger or smaller than a car?").
- "open": anything else: an open question ("What colour is it?"), a request for a hint or the answer, or not a question at all.

The "answer":
- For yes_no, exactly one of:
${ANSWERS.map((a) => `  - "${a.label}": ${a.description}`).join('\n')}
- For either_or, the alternative that fits, in a word or two taken from the question ("Bigger"), or "Both", "Neither", "All of them" or "None of them".
- For open, an empty string.

"guessed" is true only when the player names the secret thing itself as their guess. Another name, a synonym, a regional word or a different spelling counts, and so does a hedge around it ("Is it a type of penguin?" when it is a penguin). A broader category, a particular kind of it named outright, a relative or something merely similar does not count. Asking about a property or a category ("Is it an animal?") is never a guess.

"close" is true when the player guesses something that is nearly the secret thing without being it: a close relative, a particular kind of it, a slightly different variety, or the same sort of object in another form (a cup when it is a mug, a puppy when it is a dog). Otherwise false.`

const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['form', 'answer', 'guessed', 'close'],
  properties: {
    form: { type: 'string', enum: ['yes_no', 'either_or', 'open'] },
    answer: { type: 'string' },
    guessed: { type: 'boolean' },
    close: { type: 'boolean' },
  },
}

const KIND_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind'],
  properties: { kind: { type: 'string', enum: KINDS } },
}

const secretLine = (thing) => `The secret thing is: ${thing}.`

// The traditional opening question, asked on the player's behalf
export async function refereeOpening(model, effort, thing) {
  const { data } = await complete({
    model,
    effort,
    system: SYSTEM,
    input:
      `${secretLine(thing)}\n\nIs the secret thing animal, vegetable, mineral or other, in the traditional twenty-questions ` +
      'sense? Animal: a creature, or something made mostly from one. Vegetable: a plant or fungus, or something made mostly ' +
      'from plants. Mineral: rock, metal, glass, plastic or other non-living material, or an object made mostly of it. ' +
      'Other: none of those, such as a place, a person’s achievement, an event, an idea or a feeling.',
    schema: KIND_SCHEMA,
  })
  if (!KINDS.includes(data.kind)) throw new Error(`The referee gave an unknown kind: ${data.kind}`)
  return data.kind
}

// → { answer, choice, close, guessed, open }, like ask() in twenty-questions.js
export async function refereeAnswer(model, effort, thing, question) {
  const { data } = await complete({
    model,
    effort,
    system: SYSTEM,
    input: `${secretLine(thing)}\n\nThe player asks: "${question}"`,
    schema: ANSWER_SCHEMA,
  })
  const guessed = !!data.guessed
  const close = !guessed && !!data.close
  if (data.form === 'either_or' && data.answer) {
    const answer = String(data.answer).trim().slice(0, 60)
    return { answer: answer.charAt(0).toUpperCase() + answer.slice(1), choice: true, guessed, close, open: false }
  }
  if (data.form === 'open' && !guessed) return { answer: null, choice: false, guessed, close, open: true }
  const label = guessed ? 'Yes' : LABELS.find((l) => l.toLowerCase() === String(data.answer).trim().toLowerCase())
  if (!label) throw new Error(`The referee gave an answer that isn't one of the options: ${data.answer}`)
  return { answer: label, choice: false, guessed, close, open: false }
}
