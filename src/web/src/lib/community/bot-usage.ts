import type { BotTurnUsageSummary, BotUsagePeriod, BotUsageReport, ChannelUsageReport, CommunityBotTurnUsage } from "@ameyateams/shared"
import { queryOptions, type QueryClient } from "@tanstack/react-query"
import { apiFetch } from "@/lib/api/client"
import { formatModelShortLabel } from "./model-label"

const viewerTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

export const channelUsageKey = (channelId: string) => ["community", "channel-usage", channelId] as const
export const botUsageKey = (botId: string, period: BotUsagePeriod) => ["community", "bot-usage", botId, period] as const

export function channelUsageQueryOptions(channelId: string) {
  return queryOptions({
    queryKey: channelUsageKey(channelId),
    queryFn: ({ signal }) => apiFetch<ChannelUsageReport>(
      `/api/community/channels/${encodeURIComponent(channelId)}/usage?tz=${encodeURIComponent(viewerTimeZone())}`,
      { signal },
    ),
    staleTime: 60_000,
  })
}

export function botUsageQueryOptions(botId: string, period: BotUsagePeriod) {
  return queryOptions({
    queryKey: botUsageKey(botId, period),
    queryFn: ({ signal }) => apiFetch<BotUsageReport>(
      `/api/community/bots/${encodeURIComponent(botId)}/usage?period=${period}&tz=${encodeURIComponent(viewerTimeZone())}`,
      { signal },
    ),
    staleTime: 30_000,
  })
}

/** Fold a live turn into the cached channel report (footnotes and today's total). */
export function mergeTurnIntoChannelUsage(report: ChannelUsageReport, turn: BotTurnUsageSummary): ChannelUsageReport {
  if (report.turns.some((existing) => existing.id === turn.id)) return report
  const countsToday = turn.turnFinishedAt >= report.since
  return {
    ...report,
    totals: countsToday
      ? {
          input: report.totals.input + turn.inputTokens,
          output: report.totals.output + turn.outputTokens,
          cacheRead: report.totals.cacheRead + turn.cacheReadTokens,
          cacheCreation: report.totals.cacheCreation + turn.cacheCreationTokens,
          total: report.totals.total + turn.totalTokens,
          turns: report.totals.turns + 1,
        }
      : report.totals,
    turns: turn.lastMessageId ? [turn, ...report.turns] : report.turns,
  }
}

export function applyTurnUsageEvent(queryClient: QueryClient, event: CommunityBotTurnUsage) {
  const channelId = event.turn.channelId
  if (!channelId) return
  queryClient.setQueryData<ChannelUsageReport>(channelUsageKey(channelId), (report) => (
    report ? mergeTurnIntoChannelUsage(report, event.turn) : report
  ))
  void queryClient.invalidateQueries({ queryKey: ["community", "bot-usage", event.botId] })
}

export function turnFootnote(turn: Pick<BotTurnUsageSummary, "totalTokens" | "model">, formatTokens: (tokens: number) => string): string {
  const model = formatModelShortLabel(turn.model)
  return model ? `${formatTokens(turn.totalTokens)} tokens · ${model}` : `${formatTokens(turn.totalTokens)} tokens`
}
