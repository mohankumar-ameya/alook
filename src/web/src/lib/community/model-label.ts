const FAMILY_LABELS: Record<string, string> = {
  opus: "Opus",
  sonnet: "Sonnet",
  haiku: "Haiku",
  fable: "Fable",
}

/**
 * Short human model label: claude-opus-4-7 → "Opus 4.7", claude-sonnet-5-5 →
 * "Sonnet 5.5", gpt-5-codex → "gpt-5-codex". `withVersion: false` keeps only
 * the family ("Opus") for tight badges.
 */
export function formatModelShortLabel(model: string | null | undefined, { withVersion = true } = {}): string | null {
  if (!model) return null
  const id = model.trim().toLowerCase().replace(/\[1m\]$/, "").replace(/-\d{8}$/, "")
  const claude = /^(?:.*\/)?claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d+))?$/.exec(id)
  if (claude) {
    const family = FAMILY_LABELS[claude[1]!]!
    if (!withVersion) return family
    return claude[3] ? `${family} ${claude[2]}.${claude[3]}` : `${family} ${claude[2]}`
  }
  if (FAMILY_LABELS[id]) return FAMILY_LABELS[id]!
  return id.slice(id.lastIndexOf("/") + 1)
}
