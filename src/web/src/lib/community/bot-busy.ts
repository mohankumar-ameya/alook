import type { BotBusySnapshot, CommunityBotBusy } from "@ameyateams/shared"
import type { QueryClient } from "@tanstack/react-query"
import { getCommunityRuntime } from "@/stores/community/runtime-owner"

export type BotBusyEntry = BotBusySnapshot & { receivedAt: number }

export type BotBusyDisplay =
  | { kind: "idle" }
  | { kind: "unknown" }
  | { kind: "thinking" }
  | { kind: "writing" }
  | { kind: "tool_call"; tool: string | null; target: string | null }

export const BOT_BUSY_DEBOUNCE_MS = 200
export const BOT_BUSY_UNKNOWN_AFTER_MS = 10_000

const hasDetail = (entry: Pick<BotBusySnapshot, "tool" | "target">) => entry.tool !== null || entry.target !== null

/**
 * Audience and owner copies of one transition share a `seq`. A newer `seq`
 * always wins; at equal `seq` only the detailed (owner) copy may replace the
 * redacted one, so arrival order never strips the owner's tool detail.
 */
export function mergeBotBusy(
  current: BotBusyEntry | undefined,
  event: Pick<CommunityBotBusy, "botId" | "seq" | "state" | "tool" | "target" | "at">,
  receivedAt: number,
): BotBusyEntry | null | undefined {
  const incoming: BotBusyEntry = {
    botId: event.botId,
    seq: event.seq,
    state: event.state,
    tool: event.tool ?? null,
    target: event.target ?? null,
    at: event.at,
    receivedAt,
  }
  if (current) {
    if (incoming.seq < current.seq) return undefined
    if (incoming.seq === current.seq && (!hasDetail(incoming) || hasDetail(current))) {
      return { ...current, receivedAt }
    }
  }
  return incoming.state === "idle" ? null : incoming
}

export function applyBotBusyEvent(queryClient: QueryClient, event: CommunityBotBusy, receivedAt = Date.now()) {
  const ui = getCommunityRuntime(queryClient).ui
  ui.setState((state) => {
    const current = state.botBusy.get(event.botId)
    const next = mergeBotBusy(current, event, receivedAt)
    if (next === undefined) return state
    const botBusy = new Map(state.botBusy)
    if (next === null) {
      if (!current) return state
      botBusy.delete(event.botId)
    } else {
      botBusy.set(event.botId, next)
    }
    return { ...state, botBusy }
  })
}

export function botBusyDisplay(
  entry: BotBusyEntry | undefined,
  { expired, connectionUnknown }: { expired: boolean; connectionUnknown: boolean },
): BotBusyDisplay {
  if (!entry) return { kind: "idle" }
  if (connectionUnknown) return { kind: "unknown" }
  if (expired) return { kind: "idle" }
  if (entry.state === "tool_call") return { kind: "tool_call", tool: entry.tool, target: entry.target }
  if (entry.state === "idle") return { kind: "idle" }
  return { kind: entry.state }
}

const TOOL_VERBS: Record<string, string> = {
  read: "reading",
  view: "reading",
  edit: "editing",
  multiedit: "editing",
  write: "editing",
  notebookedit: "editing",
  apply_patch: "editing",
  grep: "searching",
  glob: "searching",
  search: "searching",
  ls: "browsing",
  list: "browsing",
  bash: "running",
  shell: "running",
  exec: "running",
  webfetch: "fetching",
  websearch: "searching the web",
  task: "delegating",
}

export function botBusyLabel(display: BotBusyDisplay): string | null {
  switch (display.kind) {
    case "idle":
      return null
    case "unknown":
      return "status unknown"
    case "thinking":
      return "thinking"
    case "writing":
      return "writing…"
    case "tool_call": {
      if (!display.tool) return "running tool"
      const verb = TOOL_VERBS[display.tool.toLowerCase()]
      if (!verb) return display.target ? `${display.tool} ${display.target}` : `running ${display.tool}`
      return display.target ? `${verb} ${display.target}` : verb
    }
  }
}
