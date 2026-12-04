import { z } from "zod"

export const BOT_BUSY_STATES = ["thinking", "tool_call", "writing", "idle"] as const
export const BotBusyStateSchema = z.enum(BOT_BUSY_STATES)
export type BotBusyState = z.infer<typeof BotBusyStateSchema>

export const BOT_BUSY_TOOL_MAX = 64
export const BOT_BUSY_TARGET_MAX = 256
export const BOT_BUSY_MIN_INTERVAL_MS = 300
export const BOT_BUSY_HEARTBEAT_MS = 5_000
export const BOT_BUSY_EXPIRE_MS = 15_000
export const BOT_BUSY_STORAGE_PREFIX = "bot-busy:"

/** Daemon → server. `seq` is monotonic per bot and survives daemon restarts. */
export const AgentBusyMessageSchema = z.object({
  type: z.literal("agent_busy"),
  agentId: z.string().min(1),
  seq: z.number().int().nonnegative(),
  state: BotBusyStateSchema,
  tool: z.string().min(1).max(BOT_BUSY_TOOL_MAX).optional(),
  target: z.string().min(1).max(BOT_BUSY_TARGET_MAX).optional(),
})
export type AgentBusyMessage = z.infer<typeof AgentBusyMessageSchema>

export type BotBusySnapshot = {
  botId: string
  seq: number
  state: BotBusyState
  tool: string | null
  target: string | null
  at: string
}

export function botBusySnapshotFromFrame(frame: AgentBusyMessage, at: string): BotBusySnapshot {
  const detailed = frame.state === "tool_call"
  return {
    botId: frame.agentId,
    seq: frame.seq,
    state: frame.state,
    tool: detailed ? frame.tool ?? null : null,
    target: detailed ? frame.target ?? null : null,
    at,
  }
}

/** Channel audiences see the state only; tool name and target stay with the owner. */
export function redactBotBusySnapshot(snapshot: BotBusySnapshot): BotBusySnapshot {
  return { ...snapshot, tool: null, target: null }
}

export const BOT_CONTEXT_ABOUT_TO_COMPACT_PERCENT = 85
export const BOT_CONTEXT_STORAGE_PREFIX = "bot-context:"
export const BOT_CONTEXT_MODEL_MAX = 128

/** Daemon → server. `limit`/`percent` are null when the model has no known context window. */
export const AgentContextUsageMessageSchema = z.object({
  type: z.literal("agent_context_usage"),
  agentId: z.string().min(1),
  sessionTokens: z.number().int().nonnegative(),
  limit: z.number().int().positive().nullable(),
  percent: z.number().int().min(0).max(100).nullable(),
  aboutToCompact: z.boolean(),
  model: z.string().min(1).max(BOT_CONTEXT_MODEL_MAX).nullable(),
  compactedAt: z.string().datetime().nullable(),
})
export type AgentContextUsageMessage = z.infer<typeof AgentContextUsageMessageSchema>

export const BotContextUsageSchema = z.object({
  sessionTokens: z.number().int().nonnegative(),
  limit: z.number().int().positive().nullable(),
  percent: z.number().int().min(0).max(100).nullable(),
  aboutToCompact: z.boolean(),
  model: z.string().max(BOT_CONTEXT_MODEL_MAX).nullable(),
  compactedAt: z.string().nullable(),
  at: z.string(),
})
export type BotContextUsage = z.infer<typeof BotContextUsageSchema>

export function contextUsagePercent(sessionTokens: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null
  return Math.min(100, Math.round((sessionTokens / limit) * 100))
}

export function botContextUsageFromFrame(frame: AgentContextUsageMessage, at: string): BotContextUsage {
  const percent = contextUsagePercent(frame.sessionTokens, frame.limit)
  return {
    sessionTokens: frame.sessionTokens,
    limit: frame.limit,
    percent,
    aboutToCompact: percent !== null && percent > BOT_CONTEXT_ABOUT_TO_COMPACT_PERCENT,
    model: frame.model,
    compactedAt: frame.compactedAt,
    at,
  }
}

/**
 * Whether a new snapshot is worth persisting and broadcasting: the first one,
 * a whole-percent move, a compaction, a model change, or 30s of staleness.
 */
export function botContextUsageChanged(prior: BotContextUsage | undefined, next: BotContextUsage): boolean {
  if (!prior) return true
  if (prior.percent !== next.percent || prior.compactedAt !== next.compactedAt || prior.model !== next.model) return true
  if (prior.percent === null && prior.sessionTokens !== next.sessionTokens) return true
  return Date.parse(next.at) - Date.parse(prior.at) >= 30_000
}
