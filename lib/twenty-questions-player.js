import { complete } from './twenty-questions-llm'

/*
 * An AI player for twenty questions. It sees only the questions so far and
 * their answers, never the secret, and writes its next question (or guess).
 *
 * The answers come from the referee (twenty-questions-referee.js).
 */

const INSTRUCTIONS = `You are playing twenty questions. Someone has chosen a secret thing and you have to work out what it is. Each turn you ask one question and get an answer.

- Ask a yes-or-no question ("Is it made of metal?") or a this-or-that one ("Is it bigger or smaller than a car?").
- Yes-or-no questions are answered Yes, Usually, Sometimes, Rarely or No. Depends means your question could be read two ways: ask it more precisely. Not sure means the answer isn't known: ask something else. This-or-that questions are answered with whichever options fit, or Both or Neither.
- Don't repeat a question or ask something the answers already settle.
- Prefer a question that rules out about half of what is still possible.
- When you think you know, guess by naming the one specific thing ("Is it a lemon?"). You win as soon as you name it.
- Twenty is the target, not a limit: past twenty, keep going and close in.
- Reply with your next question only, nothing else.`

function transcript(kind, turns) {
  const lines = [`0. Is it animal, vegetable, mineral or other? → ${kind}`]
  turns.forEach((t, i) => {
    const answer = t.open ? "(not a yes-or-no or this-or-that question, so it didn't count)" : `${t.answer}${t.close ? ' (close!)' : ''}`
    lines.push(`${i + 1}. ${t.q} → ${answer}`)
  })
  const left = 20 - turns.length
  const target = left > 0 ? `Questions left to reach the target of twenty: ${left}` : 'You are past twenty questions: close in and guess.'
  return `Questions so far:\n${lines.join('\n')}\n\n${target}\n\nYour next question:`
}

// The first non-empty line, unquoted, as a question
function firstLine(text) {
  const line = text
    .split('\n')
    .map((l) => l.replace(/^[\s"“'*-]+|[\s"”'*]+$/g, ''))
    .find((l) => l)
  if (!line) throw new Error('No question came back')
  return line.slice(0, 160)
}

// effort: one of EFFORTS, or '' for the model's own default
export async function nextQuestion(model, effort, kind, turns) {
  const { text, servedBy } = await complete({ model, effort, system: INSTRUCTIONS, input: transcript(kind, turns) })
  return { question: firstLine(text), servedBy }
}
