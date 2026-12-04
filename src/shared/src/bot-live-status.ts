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
