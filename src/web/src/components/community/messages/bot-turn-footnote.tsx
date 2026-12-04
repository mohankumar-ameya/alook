"use client"

import { useQuery } from "@tanstack/react-query"
import { createContext, useContext } from "react"
import { channelUsageQueryOptions, turnFootnote } from "@/lib/community/bot-usage"
import { formatTokenCount } from "@/lib/community/token-format"

const MessageUsageChannelContext = createContext<string | null>(null)

/** Scopes per-message token footnotes to the conversation being rendered. */
export const MessageUsageChannelProvider = MessageUsageChannelContext.Provider

export function BotTurnFootnote({ messageId }: { messageId: string }) {
  const channelId = useContext(MessageUsageChannelContext)
  const { data: turn } = useQuery({
    ...channelUsageQueryOptions(channelId ?? ""),
    enabled: channelId !== null,
    select: (report) => report.turns.find((candidate) => candidate.lastMessageId === messageId) ?? null,
  })
  if (!turn) return null
  return (
    <div data-message-turn-footnote className="mt-0.5 text-2xs text-text-tertiary tabular-nums">
      {turnFootnote(turn, formatTokenCount)}
    </div>
  )
}

export function ChannelUsageToday({ channelId, className }: { channelId: string; className?: string }) {
  const { data: total } = useQuery({
    ...channelUsageQueryOptions(channelId),
    select: (report) => report.totals.total,
  })
  if (!total) return null
  return (
    <span data-channel-usage-today className={["shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums", className ?? ""].join(" ")}>
      This channel today: {formatTokenCount(total)} tokens
    </span>
  )
}
