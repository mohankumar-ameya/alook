import { z } from "zod"

export const BOT_TURN_USAGE_MODEL_MAX = 128
export const BOT_TURN_USAGE_PUSH_MIN_INTERVAL_MS = 500
export const BOT_TURN_USAGE_PUSH_STORAGE_PREFIX = "bot-turn-push:"

const tokenCount = z.number().int().nonnegative()

/** Daemon → server, once per completed turn that used tokens. */
export const BotTurnUsageMessageSchema = z.object({
  type: z.literal("bot_turn_usage"),
  agentId: z.string().min(1),
  turnId: z.string().min(1).max(128),
  sessionId: z.string().min(1).max(256).nullable(),
  model: z.string().min(1).max(BOT_TURN_USAGE_MODEL_MAX).nullable(),
  inputTokens: tokenCount,
  outputTokens: tokenCount,
  cacheReadTokens: tokenCount,
  cacheCreationTokens: tokenCount,
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  channelId: z.string().min(1).max(128).nullable(),
})
export type BotTurnUsageMessage = z.infer<typeof BotTurnUsageMessageSchema>

export const BotTurnUsageSummarySchema = z.object({
  id: z.string(),
  botId: z.string(),
  model: z.string().nullable(),
  inputTokens: tokenCount,
  outputTokens: tokenCount,
  cacheReadTokens: tokenCount,
  cacheCreationTokens: tokenCount,
  totalTokens: tokenCount,
  lastMessageId: z.string().nullable(),
  channelId: z.string().nullable(),
  sessionId: z.string().nullable(),
  turnStartedAt: z.string(),
  turnFinishedAt: z.string(),
})
export type BotTurnUsageSummary = z.infer<typeof BotTurnUsageSummarySchema>

export function turnUsageTotal(turn: Pick<BotTurnUsageSummary, "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheCreationTokens">): number {
  return turn.inputTokens + turn.outputTokens + turn.cacheReadTokens + turn.cacheCreationTokens
}

export const BOT_USAGE_PERIODS = ["today", "week", "month"] as const
export type BotUsagePeriod = (typeof BOT_USAGE_PERIODS)[number]
export const BOT_USAGE_GROUPS = ["day", "hour"] as const
export type BotUsageGroup = (typeof BOT_USAGE_GROUPS)[number]

export type BotUsageTotals = {
  input: number
  output: number
  cacheRead: number
  cacheCreation: number
  total: number
  turns: number
}

export type BotUsageReport = {
  period: BotUsagePeriod
  group: BotUsageGroup
  since: string
  totals: BotUsageTotals
  byModel: Array<{ model: string | null } & BotUsageTotals>
  timeline: Array<{ period: string; tokens: number }>
  sessions: Array<{ sessionId: string | null; firstAt: string; lastAt: string } & BotUsageTotals>
}

export type ChannelUsageReport = {
  since: string
  totals: BotUsageTotals
  turns: BotTurnUsageSummary[]
}
