import type { BotSummary } from "@/lib/community/bots"
import { formatModelShortLabel } from "@/lib/community/model-label"
import { formatTokenCount, formatTokenCountExact } from "@/lib/community/token-format"

type BadgeBot = Pick<BotSummary, "usage" | "modelObservation" | "modelName" | "latestTurnModel">

export function todayTokenTotal(usage: BotSummary["usage"]): number | null {
  const today = usage?.days.at(-1)
  if (!today || today.period !== "in_progress") return null
  const metrics = [today.metrics.input, today.metrics.output, today.metrics.cache]
  if (metrics.every((metric) => metric === null)) return null
  return metrics.reduce<number>((sum, metric) => sum + (metric ?? 0), 0)
}

/** Compact "Opus · 12.4k" pill: latest model family and today's tokens. */
export function BotUsageBadge({ bot }: { bot: BadgeBot }) {
  const model = bot.latestTurnModel ?? bot.modelObservation?.model ?? bot.modelName ?? null
  const family = formatModelShortLabel(model, { withVersion: false })
  const tokens = todayTokenTotal(bot.usage)
  if (!family && tokens === null) return null
  const label = [family, tokens === null ? null : formatTokenCount(tokens)].filter(Boolean).join(" · ")
  const title = [model, tokens === null ? null : `${formatTokenCountExact(tokens)} tokens today`].filter(Boolean).join(" · ")
  return (
    <span
      data-bot-usage-badge
      title={title}
      className="inline-flex shrink-0 items-center rounded-full bg-surface-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums"
    >
      {label}
    </span>
  )
}
