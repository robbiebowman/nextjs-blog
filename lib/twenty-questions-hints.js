/*
 * "Give me a good question": GPT-6 Luna writes the player's next question
 * from the questions and answers so far. It is never told the secret, so it
 * plays fair: it's as much in the dark as the player.
 */

const RESPONSES_URL = 'https://api.openai.com/v1/responses'
const MODEL = 'gpt-6-luna'

const INSTRUCTIONS = `You help a player in a game of twenty questions. Someone is thinking of a secret thing; you don't know what it is either. From the questions asked so far and their answers, write the single best next question for the player to ask.

- It can be a yes-or-no question ("Is it made of metal?") or a this-or-that one ("Is it bigger or smaller than a car?").
- It must not repeat a question already asked, or ask something the answers already settle.
- Prefer a question that rules out about half of what is still possible.
- If the answers point clearly at one particular thing, the best question is to guess it ("Is it a lemon?").
- Keep it short and plain, like something a person would say. Reply with the question only.`

function transcript(kind, turns) {
  const lines = [`0. Is it animal, vegetable, mineral or other? → ${kind}`]
  turns.forEach((t, i) => lines.push(`${i + 1}. ${t.q} → ${t.answer}`))
  const left = 20 - turns.length
  const target = left > 0 ? `Questions left to reach the target of twenty: ${left}` : 'The player is past twenty questions: it is time to close in and guess.'
  return `Questions so far (yes-or-no answers are Yes, Usually, Sometimes, Rarely or No; Depends means the question could be read two ways, and Not sure means the answer isn't known):\n${lines.join('\n')}\n\n${target}`
}

// kind and turns come from the page: only what the player has already seen
export async function suggest(kind, turns) {
  const res = await fetch(RESPONSES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      reasoning: { effort: 'low' },
      instructions: INSTRUCTIONS,
      input: transcript(kind, turns),
      max_output_tokens: 1500,
    }),
  })
  if (!res.ok) throw new Error(`Responses API ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const text = (data.output || [])
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content || [])
    .map((c) => c.text || '')
    .join(' ')
  const question = text
    .split('\n')
    .map((l) => l.replace(/^[\s"“'*-]+|[\s"”'*]+$/g, ''))
    .find((l) => l)
  if (!question) throw new Error('No question came back')
  return question.slice(0, 160)
}
