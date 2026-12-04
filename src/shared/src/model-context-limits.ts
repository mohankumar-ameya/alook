/**
 * Context window sizes (input tokens a session can hold before the runtime
 * must compact), keyed by canonical model id. Lookups normalize provider
 * prefixes, date suffixes and the Claude `[1m]` long-context marker. A model
 * missing from this table has no context bar.
 */
export const MODEL_CONTEXT_LIMITS: Readonly<Record<string, number>> = {
  "claude-opus-5-5": 200_000,
  "claude-sonnet-5-5": 200_000,
  "claude-haiku-5-5": 200_000,
  "claude-fable-5-1": 200_000,
  "claude-opus-4-7": 200_000,
  "claude-opus-4-6": 200_000,
  "claude-opus-4-5": 200_000,
  "claude-opus-4-1": 200_000,
  "claude-opus-4": 200_000,
  "claude-sonnet-4-5": 200_000,
  "claude-sonnet-4": 200_000,
  "claude-haiku-4-5": 200_000,
  "claude-3-7-sonnet": 200_000,
  "claude-3-5-haiku": 200_000,
  opus: 200_000,
  sonnet: 200_000,
  haiku: 200_000,
  "codex-1": 192_000,
  "codex-mini-latest": 200_000,
  "gpt-5-codex": 272_000,
  "gpt-5.1-codex": 272_000,
  "gpt-5.1-codex-max": 272_000,
  "gpt-5": 272_000,
  "gpt-5.1": 272_000,
  "gpt-5-mini": 272_000,
  "o3": 200_000,
  "o4-mini": 200_000,
  "gpt-4.1": 1_047_576,
}

const LONG_CONTEXT_LIMIT = 1_000_000

function canonicalModelId(model: string): { id: string; longContext: boolean } {
  let id = model.trim().toLowerCase()
  const longContext = /\[1m\]$/.test(id)
  id = id.replace(/\[1m\]$/, "")
  id = id.slice(id.lastIndexOf("/") + 1)
  id = id.replace(/-\d{8}$/, "")
  return { id, longContext }
}

export function modelContextLimit(model: string | null | undefined): number | null {
  if (!model) return null
  const { id, longContext } = canonicalModelId(model)
  const limit = MODEL_CONTEXT_LIMITS[id]
  if (limit === undefined) return null
  return longContext && id.startsWith("claude") ? LONG_CONTEXT_LIMIT : limit
}
