import Anthropic from '@anthropic-ai/sdk'
import { isClaude } from './twenty-questions-models'

/*
 * An AI player for twenty questions. It sees only the questions so far and
 * their answers, never the secret, and writes its next question (or guess).
 * The answers still come from the Decisions API oracle in twenty-questions.js.
 *
 * Claude models go through the Anthropic API (ANTHROPIC_API_KEY); any other
 * model name is taken to be OpenAI's and goes through the Responses API
 * (OPENAI_API_KEY).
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

async function askOpenAI(model, effort, input) {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      instructions: INSTRUCTIONS,
      input,
      ...(effort ? { reasoning: { effort } } : {}),
      max_output_tokens: 16000,
    }),
  })
  if (!res.ok) throw new Error(`Responses API ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const text = (data.output || [])
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content || [])
    .map((c) => c.text || '')
    .join('\n')
  return { question: firstLine(text), servedBy: data.model || model }
}

let anthropic
async function askClaude(model, effort, input) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set')
  anthropic ||= new Anthropic()
  // Haiku has no server-side fallback; the others fall back on a refusal,
  // which the page shows by naming the model that answered
  const fallback = !/^claude-haiku/i.test(model)
  const response = await anthropic.beta.messages.create({
    model,
    max_tokens: 16000,
    system: INSTRUCTIONS,
    ...(effort ? { output_config: { effort } } : {}),
    messages: [{ role: 'user', content: input }],
    ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
  })
  if (response.stop_reason === 'refusal') throw new Error(`${model} declined to ask a question`)
  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
  return { question: firstLine(text), servedBy: response.model }
}

// effort: one of EFFORTS, or '' for the model's own default
export async function nextQuestion(model, effort, kind, turns) {
  const input = transcript(kind, turns)
  return isClaude(model) ? askClaude(model, effort, input) : askOpenAI(model, effort, input)
}
