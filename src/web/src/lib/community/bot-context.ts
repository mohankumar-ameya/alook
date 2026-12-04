import type { BotContextUsage, CommunityBotContextUsage } from "@ameyateams/shared"
import type { QueryClient } from "@tanstack/react-query"
import { getCommunityRuntime } from "@/stores/community/runtime-owner"
import { formatTokenCount, formatTokenCountExact } from "./token-format"

export type ContextLevel = "ok" | "warn" | "critical"

export const JUST_COMPACTED_FLASH_MS = 3_000

export function contextLevel(percent: number): ContextLevel {
  if (percent >= 90) return "critical"
  if (percent >= 70) return "warn"
  return "ok"
}

export function contextUsageTooltip(usage: Pick<BotContextUsage, "sessionTokens" | "limit" | "percent">): string | null {
  if (usage.limit === null || usage.percent === null) return null
  return `${formatTokenCountExact(usage.sessionTokens)} / ${formatTokenCountExact(usage.limit)} tokens (${usage.percent}%)`
}

export function contextUsageShortLabel(usage: Pick<BotContextUsage, "sessionTokens" | "limit">): string | null {
  if (usage.limit === null) return null
  return `${formatTokenCount(usage.sessionTokens)} / ${formatTokenCount(usage.limit)}`
}

/** The newer of a list-endpoint seed and a live snapshot, by server timestamp. */
export function newerContextUsage(
  seed: BotContextUsage | null | undefined,
  live: BotContextUsage | null | undefined,
): BotContextUsage | null {
  if (!seed) return live ?? null
  if (!live) return seed
  return Date.parse(live.at) >= Date.parse(seed.at) ? live : seed
}

export function applyBotContextUsageEvent(queryClient: QueryClient, event: CommunityBotContextUsage) {
  const ui = getCommunityRuntime(queryClient).ui
  ui.setState((state) => {
    const current = state.botContext.get(event.botId)
    if (current && Date.parse(current.at) > Date.parse(event.usage.at)) return state
    const botContext = new Map(state.botContext)
    botContext.set(event.botId, event.usage)
    return { ...state, botContext }
  })
}
