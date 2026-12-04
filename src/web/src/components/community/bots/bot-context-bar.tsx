"use client"

import type { BotContextUsage } from "@ameyateams/shared"
import { TriangleAlert } from "lucide-react"
import { useEffect, useState } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  JUST_COMPACTED_FLASH_MS,
  contextLevel,
  contextUsageShortLabel,
  contextUsageTooltip,
  newerContextUsage,
  type ContextLevel,
} from "@/lib/community/bot-context"
import { useCommunityStore } from "@/stores/community"
import { cn } from "@/lib/utils"

const FILL_CLASS: Record<ContextLevel, string> = {
  ok: "bg-status-online",
  warn: "bg-warning",
  critical: "bg-caution",
}

export function useBotContextUsage(botId: string, seed?: BotContextUsage | null): BotContextUsage | null {
  const live = useCommunityStore((s) => s.botContext.get(botId))
  return newerContextUsage(seed, live)
}

function useJustCompacted(compactedAt: string | null): boolean {
  const [flashFor, setFlashFor] = useState<string | null>(null)
  useEffect(() => {
    if (!compactedAt) return
    const remaining = Date.parse(compactedAt) + JUST_COMPACTED_FLASH_MS - Date.now()
    if (remaining <= 0) return
    const show = setTimeout(() => setFlashFor(compactedAt), 0)
    const hide = setTimeout(() => setFlashFor(null), remaining)
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
  }, [compactedAt])
  return compactedAt !== null && flashFor === compactedAt
}

export function BotContextBar({ usage, variant = "full", className }: {
  usage: BotContextUsage | null
  variant?: "full" | "mini"
  className?: string
}) {
  const justCompacted = useJustCompacted(usage?.compactedAt ?? null)
  if (!usage || usage.limit === null || usage.percent === null) return null
  const level = contextLevel(usage.percent)
  const tooltip = contextUsageTooltip(usage)
  const bar = (
    <span
      role="meter"
      aria-label="Context window used"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={usage.percent}
      aria-valuetext={tooltip ?? undefined}
      data-bot-context-level={level}
      className={cn(
        "relative block h-1.5 shrink-0 overflow-hidden rounded-full bg-surface-muted",
        variant === "mini" ? "w-10" : "w-24",
      )}
    >
      <span
        className={cn("absolute inset-0 origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none", FILL_CLASS[level])}
        style={{ transform: `scaleX(${usage.percent / 100})` }}
      />
    </span>
  )

  return (
    <Tooltip>
      <TooltipTrigger
        render={(
          <span
            data-bot-context-bar={variant}
            className={cn("inline-flex min-w-0 items-center gap-2 text-xs text-muted-foreground", className)}
          />
        )}
      >
        {bar}
        {variant === "full" && <span className="shrink-0 font-mono tabular-nums">{contextUsageShortLabel(usage)}</span>}
        {justCompacted ? (
          <span data-bot-context-compacted className="shrink-0 text-status-online">just compacted</span>
        ) : level === "critical" ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-caution">
            <TriangleAlert aria-hidden className="size-3" />
            {variant === "full" && "compacting soon"}
            {variant === "mini" && <span className="sr-only">compacting soon</span>}
          </span>
        ) : variant === "full" && usage.aboutToCompact ? (
          <span className="shrink-0 text-warning">compacting soon</span>
        ) : null}
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  )
}

export function LiveBotContextBar({ botId, seed, variant, className }: {
  botId: string
  seed?: BotContextUsage | null
  variant?: "full" | "mini"
  className?: string
}) {
  const usage = useBotContextUsage(botId, seed)
  return <BotContextBar usage={usage} variant={variant} className={className} />
}
