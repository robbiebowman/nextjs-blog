import Anthropic from '@anthropic-ai/sdk'
import { isClaude } from './twenty-questions-models'

/*
 * One call to a chat model, Claude or OpenAI, for the watch-an-AI page: the
 * player that asks the questions and the referee that answers them. With a
 * JSON schema, the reply is parsed and returned as an object.
 *
 * Claude goes through the Anthropic API (ANTHROPIC_API_KEY); any other model
 * name is OpenAI's, through the Responses API (OPENAI_API_KEY).
 */

async function openai({ model, effort, system, input, schema }) {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      instructions: system,
      input,
      ...(effort ? { reasoning: { effort } } : {}),
      ...(schema ? { text: { format: { type: 'json_schema', name: 'reply', schema, strict: true } } } : {}),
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
  return { text, servedBy: data.model || model }
}

let anthropic
async function claude({ model, effort, system, input, schema }) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set')
  anthropic ||= new Anthropic()
  const outputConfig = { ...(effort ? { effort } : {}), ...(schema ? { format: { type: 'json_schema', schema } } : {}) }
  // Haiku has no server-side fallback; the others fall back on a refusal,
  // and servedBy says which model answered
  const fallback = !/^claude-haiku/i.test(model)
  const response = await anthropic.beta.messages.create({
    model,
    max_tokens: 16000,
    system,
    ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
    messages: [{ role: 'user', content: input }],
    ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
  })
  if (response.stop_reason === 'refusal') throw new Error(`${model} declined`)
  if (response.stop_reason === 'max_tokens') throw new Error(`${model} ran out of room before answering`)
  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
  return { text, servedBy: response.model }
}

// { model, effort ('' for the model's default), system, input, schema? }
// → { text } or, with a schema, { data }, and servedBy either way
export async function complete(opts) {
  const { text, servedBy } = await (isClaude(opts.model) ? claude(opts) : openai(opts))
  if (!opts.schema) return { text, servedBy }
  try {
    return { data: JSON.parse(text), servedBy }
  } catch {
    throw new Error(`${opts.model} didn't reply with valid JSON`)
  }
}
