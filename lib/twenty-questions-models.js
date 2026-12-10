// Shared by the watch page and the server: no API clients in here, so the
// page can import it without shipping them to the browser

export const MAX_TURNS = 40

export const MODELS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
]

// A model name to send on, not a URL or anything stranger
export const validModel = (m) => typeof m === 'string' && /^[a-z0-9][a-z0-9._-]{1,63}$/i.test(m)
