import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto'

/*
 * Twenty questions, answered by OpenAI's Decisions API: the model never
 * writes anything, it only weighs up fixed questions about the secret thing
 * and the player's question, and we turn its probabilities into answers.
 *
 * The secret travels with the player, sealed (AES-GCM) so the page can't
 * read it, which keeps the server free of game state.
 */

const DECISIONS_URL = 'https://api.openai.com/v1/decisions'
const MODEL = 'gpt-6-luna'
export const MAX_QUESTIONS = 20
export const MAX_QUESTION_LENGTH = 160

function key() {
  const secret = process.env.TWENTY_QUESTIONS_SECRET || `twenty-questions:${process.env.OPENAI_API_KEY || ''}`
  return createHash('sha256').update(secret).digest()
}

export function seal(thing) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([cipher.update(thing, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

export function unseal(token) {
  try {
    const raw = Buffer.from(String(token), 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12))
    decipher.setAuthTag(raw.subarray(12, 28))
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

async function decide(input, questions) {
  const res = await fetch(DECISIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, input, questions }),
  })
  if (!res.ok) throw new Error(`Decisions API ${res.status}: ${await res.text()}`)
  const { answers } = await res.json()
  return Object.fromEntries(answers.map((a) => [a.name, a]))
}

const secretLine = (thing) => `The secret thing in a game of twenty questions is: ${thing}.`

export const KINDS = ['animal', 'vegetable', 'mineral', 'other']

// The traditional opening question, asked on the player's behalf
export async function openingAnswer(thing) {
  const { kind } = await decide(secretLine(thing), [
    {
      type: 'choice',
      name: 'kind',
      instructions:
        'Is the secret thing animal, vegetable, mineral or other, in the traditional twenty-questions sense? ' +
        'Pick the one it is mostly made of or most belongs to.',
      choices: [
        { value: 'animal', description: 'A creature (real or mythical), or something made mostly from one.' },
        { value: 'vegetable', description: 'A plant or fungus, or something made mostly from plants: food, wood, paper, cotton.' },
        { value: 'mineral', description: 'Rock, metal, glass, plastic or other non-living material, or an object made mostly of it.' },
        { value: 'other', description: 'None of those: a place, a natural phenomenon, an event, an idea, a feeling.' },
      ],
    },
  ])
  return kind.choice
}

// The answers to a yes-or-no question, each one chosen outright by the
// model rather than read off a probability of "yes": a probability can't tell
// "it varies" from "nobody knows" from "that could mean two things"
export const ANSWERS = [
  { value: 'yes', label: 'Yes', description: 'True of the secret thing, as it usually is.' },
  { value: 'usually', label: 'Usually', description: 'True in most cases or for most examples of it, but not all.' },
  { value: 'sometimes', label: 'Sometimes', description: 'True for some examples or some of the time and false for others: it genuinely varies.' },
  { value: 'rarely', label: 'Rarely', description: 'True only in unusual cases or for a few examples of it.' },
  { value: 'no', label: 'No', description: 'Not true of the secret thing.' },
  {
    value: 'depends',
    label: 'Depends',
    description:
      'The question can reasonably be read in two clearly different ways that have different answers, so it can’t be ' +
      'answered without knowing which is meant (for example "New York" meaning the city or the state).',
  },
  {
    value: 'unknown',
    label: 'Not sure',
    description:
      'Nobody could give a reliable answer: it isn’t recorded or known, it’s a matter of opinion, or there’s no way to tell.',
  },
]
const GRADED = ['yes', 'usually', 'sometimes', 'rarely', 'no']
const labelOf = (v) => ANSWERS.find((x) => x.value === v)?.label || null

// The model's pick, except that "depends" and "not sure" have to be its
// clear first choice: a hedge it only half believes gives way to its best
// straight answer
function pickAnswer(c) {
  if (c.type !== 'choice') return null
  const prob = (v) => c.probabilities.find((x) => x.value === v)?.probability || 0
  if (GRADED.includes(c.choice) || prob(c.choice) >= 0.5) return labelOf(c.choice)
  return labelOf(GRADED.reduce((best, v) => (prob(v) > prob(best) ? v : best)))
}

// The words that open a question ("Is it", "Does it", "Can you" …), dropped
// from an alternative so that it reads as an answer
const LEAD = /^(?:(?:is|was|are|does|do|did|can|could|would|will|should|has|have|might|may)\s+(?:it|this|that|they|you|i|one|we)(?:\s+be)?\b\s*)/i

const tidy = (s) =>
  s
    .replace(/^[\s,;:]+|[\s?!.,;:]+$/g, '')
    .replace(LEAD, '')
    .replace(/^(?:more\s+like|something\s+like|either|whether)\s+/i, '')
    .trim()

// "Is it a specific animal, or a species?" → ['a specific animal', 'a species'].
// Splits on "or" (and on the commas of a list before it); null unless there
// are two to six sensible-looking alternatives.
export function alternatives(question) {
  const parts = question.split(/,?\s+or\s+/i)
  if (parts.length < 2) return null
  const last = parts.pop()
  const list = parts.length === 1 ? parts[0].split(/\s*,\s*(?=\S)/) : parts
  // "Is it a pet, or a farm animal?" keeps its opening clause whole
  const head = list.length > 1 && LEAD.test(list[0].trim()) && list.slice(1).every((x) => x.split(' ').length <= 4) ? list : [list.join(', ')]
  const options = [...head, last].map(tidy)
  // "find it indoors" or "outdoors", "made of metal" or "wood": the first
  // carries the verb the rest share, which the answer doesn't need
  // (unless the others have verbs of their own: "keep it as a pet" or "eat it")
  if (!options.slice(1).some((o) => /^(?:made|built)\b|\b(?:it|them)\b/i.test(o))) {
    options[0] = options[0]
      .replace(/^(?:made|built)\s+(?:out\s+of|of|from)\s+(?=\S)/i, '')
      .replace(/^[a-z]+\s+(?:it|them|one)\s+(?=\S)/i, '')
  }
  if (options.length > 6 || options.some((o) => !o || o.length > 60)) return null
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return null
  // "… or not?" is still a yes-or-no question
  if (/^not$/i.test(options[options.length - 1])) return null
  return options
}

export async function ask(thing, question) {
  const input = `${secretLine(thing)}\nThe player asks: "${question}"`
  const options = alternatives(question)

  const forms = [
    { value: 'yes_no', description: 'A question that can be answered yes or no ("Is it alive?", "Does it have wheels?", "Is it a dog?").' },
    ...(options
      ? [{
          value: 'either_or',
          description:
            'A question offering a few alternatives joined by "or", asking which of them is true, where a plain yes or no ' +
            'would not tell the player which ("Is it bigger or smaller than a car?", "Is it a specific animal, or a species?", ' +
            '"Can you eat it or drink it?", "Is it a cat or a dog?").',
        }]
      : []),
    { value: 'open', description: 'Anything else: an open question ("What colour is it?"), a request for a hint or the answer, or not a question at all.' },
  ]

  // What kind of question it is, judged from the question alone: shown the
  // secret, the model leans towards whichever reading has the tidier answer
  const shape = decide(`In a game of twenty questions, the player asks: "${question}"`, [
    { type: 'choice', name: 'form', instructions: "What kind of question is the player's message?", choices: forms },
  ])

  const first = decide(input, [
    {
      type: 'choice',
      name: 'answer',
      instructions:
        "Answer the player's question truthfully about the secret thing, as it usually is, the way a knowledgeable and " +
        'honest person would.',
      choices: ANSWERS.map(({ value, description }) => ({ value, description })),
    },
    {
      type: 'predicate',
      name: 'guess',
      instructions:
        'Is the player guessing what the secret thing is, by naming one specific thing (for example "Is it a dog?" or ' +
        '"Is it the Eiffel Tower?")? A hedge around a specific thing is still a guess at it ("Is it a type of penguin?", ' +
        '"Is it some kind of kettle?", "Is it a dog of some sort?"). Asking about a broad category or a property ' +
        '("Is it an animal?", "Is it a type of bird?", "Is it a fruit?", "Is it red?") is not a guess.',
    },
    {
      type: 'predicate',
      name: 'same',
      instructions:
        "Does the thing the player names refer to exactly the secret thing? Judge the thing itself, ignoring hedges " +
        'such as "a type of", "some kind of" or "of some sort": "a type of penguin" names a penguin. Another name, a ' +
        'synonym, a different spelling or a regional word for it counts (plane for aeroplane). A broader category, a ' +
        'particular kind of it named outright (emperor penguin for penguin), a relative or something merely similar does not.',
    },
    {
      type: 'predicate',
      name: 'close',
      instructions:
        'Is the thing the player names nearly the secret thing without being it: a close relative, a particular kind ' +
        'of it, a slightly different variety, or the same sort of object in another form (for example a cup when it ' +
        'is a mug, a puppy when it is a dog, or a crocodile when it is an alligator)?',
    },
  ])

  // The other layer, asked alongside the first in case it's needed: each
  // alternative on its own, and whether it names the thing outright
  const second = options
    ? decide(
        input,
        options.flatMap((o, i) => [
          {
            type: 'predicate',
            name: `fits_${i}`,
            instructions:
              `Set the other alternatives aside. If the player had asked only about "${o}", would the honest answer be ` +
              'yes, for the secret thing as it usually is in its most common, everyday sense?',
          },
          {
            type: 'predicate',
            name: `is_${i}`,
            instructions: `Does "${o}" name the secret thing itself? Another name or a synonym for it counts; a category or a relative does not.`,
          },
        ]),
      ).catch(() => null)
    : null

  const [a, { form: f }] = await Promise.all([first, shape])
  const prob = (name) => (a[name].type === 'predicate' ? a[name].probability : 0)
  // "Does it have fur or feathers?" could be taken either way, and the
  // either/or reading is the more useful one, so it wins whenever plausible
  const formP = (v) => (f.type === 'choice' ? f.probabilities.find((x) => x.value === v)?.probability || 0 : 0)
  const form = f.type !== 'choice' ? 'yes_no' : f.choice === 'open' ? 'open' : options && formP('either_or') >= 0.15 ? 'either_or' : 'yes_no'
  const guess = prob('guess') >= 0.6
  const guessed = guess && prob('same') >= 0.6
  const result = {
    answer: pickAnswer(a.answer),
    guessed,
    close: guess && !guessed && prob('close') >= 0.6,
    open: !guess && form === 'open',
  }

  if (form === 'either_or') {
    const b = await second
    if (b) {
      const p2 = (name) => (b[name]?.type === 'predicate' ? b[name].probability : 0)
      const fit = options.map((o, i) => ({ o, i, p: p2(`fits_${i}`) })).filter((x) => x.p >= 0.6)
      const word = fit.find((x) => /^(both|either|all of them)$/i.test(x.o))
      let answer
      if (fit.length === 0) answer = options.length > 2 ? 'None of them' : 'Neither'
      else if (word) answer = word.o
      else if (fit.length === 1) answer = fit[0].o
      else if (fit.length === options.length) answer = options.length > 2 ? 'All of them' : 'Both'
      else answer = fit.map((x) => x.o).join(' & ')
      const named = fit.length === 1 && p2(`is_${fit[0].i}`) >= 0.6
      return {
        ...result,
        answer: answer.charAt(0).toUpperCase() + answer.slice(1),
        choice: true,
        guessed: result.guessed || named,
        close: !named && result.close,
      }
    }
  }
  return result
}
