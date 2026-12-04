"use client"

import { BOT_BUSY_EXPIRE_MS } from "@ameyateams/shared"
import { useEffect, useState } from "react"
import {
  BOT_BUSY_DEBOUNCE_MS,
  BOT_BUSY_UNKNOWN_AFTER_MS,
  botBusyDisplay,
  botBusyLabel,
  type BotBusyDisplay,
} from "@/lib/community/bot-busy"
import { useCommunityStore } from "@/stores/community"
import { useCommunityWsStore } from "@/stores/community/ws"
import { cn } from "@/lib/utils"

const IDLE: BotBusyDisplay = { kind: "idle" }

function useConnectionUnknown(): boolean {
  const connected = useCommunityWsStore((s) => s.connectionStatus === "connected")
  const [unknown, setUnknown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setUnknown(!connected), connected ? 0 : BOT_BUSY_UNKNOWN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [connected])
  return connected ? false : unknown
}

export function useBotBusyDisplay(botId: string | null | undefined): BotBusyDisplay {
  const entry = useCommunityStore((s) => (botId ? s.botBusy.get(botId) : undefined))
  const connectionUnknown = useConnectionUnknown()
  const [expiredAt, setExpiredAt] = useState<number | null>(null)

  useEffect(() => {
    if (!entry) return
    const receivedAt = entry.receivedAt
    const timer = setTimeout(() => setExpiredAt(receivedAt), Math.max(0, receivedAt + BOT_BUSY_EXPIRE_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [entry])

  const raw = botBusyDisplay(entry, { expired: entry !== undefined && expiredAt === entry.receivedAt, connectionUnknown })
  const rawKey = JSON.stringify(raw)
  const [shown, setShown] = useState<{ key: string; display: BotBusyDisplay }>({ key: rawKey, display: raw })
  useEffect(() => {
    const timer = setTimeout(() => {
      setShown((prev) => (prev.key === rawKey ? prev : { key: rawKey, display: JSON.parse(rawKey) as BotBusyDisplay }))
    }, BOT_BUSY_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [rawKey])
  return botId ? shown.display : IDLE
}

export function BotBusyLabel({ display, className }: { display: BotBusyDisplay; className?: string }) {
  const label = botBusyLabel(display)
  if (label === null) return null
  return (
    <span
      data-bot-busy={display.kind}
      role="status"
      aria-live="polite"
      className={cn("inline-flex min-w-0 max-w-full items-center gap-1 text-xs italic text-muted-foreground", className)}
    >
      {display.kind === "unknown" && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-status-offline" />}
      <span className="min-w-0 truncate" title={label}>{label}</span>
      {display.kind === "thinking" && (
        <span aria-hidden className="inline-flex shrink-0 gap-0.5">
          <span className="size-1 rounded-full bg-muted-foreground busy-dot" />
          <span className="size-1 rounded-full bg-muted-foreground busy-dot busy-dot-delay-1" />
          <span className="size-1 rounded-full bg-muted-foreground busy-dot busy-dot-delay-2" />
        </span>
      )}
    </span>
  )
}

export function BotBusyStatus({ botId, className }: { botId: string | null | undefined; className?: string }) {
  const display = useBotBusyDisplay(botId)
  return <BotBusyLabel display={display} className={className} />
}
