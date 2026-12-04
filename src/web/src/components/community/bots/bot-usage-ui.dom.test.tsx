import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@/test/react-dom-harness"
import { channelUsageKey } from "@/lib/community/bot-usage"
import { BotTurnFootnote, ChannelUsageToday, MessageUsageChannelProvider } from "../messages/bot-turn-footnote"
import { BotUsageBadge } from "./bot-usage-badge"
import { BotUsagePanel } from "./bot-usage-panel"

const apiFetchMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/client", () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }))

const turn = (over: Record<string, unknown> = {}) => ({
  id: "t1", botId: "b1", model: "claude-opus-4-7", inputTokens: 100, outputTokens: 900, cacheReadTokens: 1_200,
  cacheCreationTokens: 100, totalTokens: 2_300, lastMessageId: "m1", channelId: "c1", sessionId: "session-abcdef123456",
  turnStartedAt: "2026-12-04T10:00:00.000Z", turnFinishedAt: "2026-12-04T10:00:05.000Z", ...over,
})

function withClient(client: QueryClient, children: ReactNode) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe("token usage UI", () => {
  beforeEach(() => apiFetchMock.mockReset())

  it("shows the model family and today's tokens on the bot card badge", () => {
    const usage = { capability: "supported" as const, days: [{ day: "2026-12-04", period: "in_progress" as const, metrics: { input: 2_000, output: 400, cache: 10_000 } }] }
    const view = render(<BotUsageBadge bot={{ usage, modelName: null, latestTurnModel: "claude-opus-4-7" }} />)
    expect(view.container.querySelector("[data-bot-usage-badge]")).toHaveTextContent("Opus · 12.4k")
    view.unmount()
    const empty = render(<BotUsageBadge bot={{ usage: undefined, modelName: null }} />)
    expect(empty.container.querySelector("[data-bot-usage-badge]")).toBeNull()
  })

  it("renders the per-message footnote and channel total from the channel usage report", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(channelUsageKey("c1"), {
      since: "2026-12-04T00:00:00.000Z",
      totals: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0, total: 45_000, turns: 3 },
      turns: [turn()],
    })
    render(withClient(client, (
      <MessageUsageChannelProvider value="c1">
        <BotTurnFootnote messageId="m1" />
        <BotTurnFootnote messageId="m-without-usage" />
        <ChannelUsageToday channelId="c1" />
      </MessageUsageChannelProvider>
    )))
    expect(document.querySelectorAll("[data-message-turn-footnote]")).toHaveLength(1)
    expect(document.querySelector("[data-message-turn-footnote]")).toHaveTextContent("2.3k tokens · Opus 4.7")
    expect(document.querySelector("[data-channel-usage-today]")).toHaveTextContent("This channel today: 45k tokens")
  })

  it("loads the owner usage report with totals, models and sessions", async () => {
    apiFetchMock.mockResolvedValue({
      period: "today", group: "hour", since: "2026-12-04T00:00:00.000Z",
      totals: { input: 110, output: 990, cacheRead: 1_200, cacheCreation: 100, total: 2_400, turns: 2 },
      byModel: [{ model: "claude-opus-4-7", input: 100, output: 900, cacheRead: 1_200, cacheCreation: 100, total: 2_300, turns: 1 }, { model: null, input: 10, output: 90, cacheRead: 0, cacheCreation: 0, total: 100, turns: 1 }],
      timeline: [{ period: "2026-12-04T10:00", tokens: 2_400 }],
      sessions: [{ sessionId: "session-abcdef123456", firstAt: "2026-12-04T10:00:00.000Z", lastAt: "2026-12-04T10:00:05.000Z", input: 110, output: 990, cacheRead: 1_200, cacheCreation: 100, total: 2_400, turns: 2 }],
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(withClient(client, <BotUsagePanel botId="b1" />))
    await waitFor(() => expect(document.querySelector("[data-bot-usage-total]")).toHaveTextContent("2.4k"))
    expect(apiFetchMock.mock.calls[0]![0]).toMatch(/^\/api\/community\/bots\/b1\/usage\?period=today&tz=/)
    expect(screen.getByText("Opus 4.7")).toBeInTheDocument()
    expect(screen.getByText("Unknown model")).toBeInTheDocument()
    expect(screen.getByText("…ef123456")).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/\$|cost/i)
  })
})
