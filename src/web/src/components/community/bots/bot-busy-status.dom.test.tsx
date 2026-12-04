import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render } from "@/test/react-dom-harness"
import { applyBotBusyEvent } from "@/lib/community/bot-busy"
import { createCommunityDbRegistry, type CommunityDbRegistry } from "@/lib/community-db/collections"
import { CommunityRuntimeProvider } from "@/stores/community/runtime"
import { BotBusyStatus } from "./bot-busy-status"

const busy = (seq: number, state: "thinking" | "tool_call" | "writing" | "idle", detail: { tool?: string; target?: string } = {}) => ({
  type: "community:bot.busy" as const,
  botId: "b1",
  seq,
  state,
  tool: detail.tool ?? null,
  target: detail.target ?? null,
  at: "2026-12-04T00:00:00.000Z",
})

describe("BotBusyStatus", () => {
  let registry: CommunityDbRegistry
  let queryClient: QueryClient

  beforeEach(() => {
    vi.useFakeTimers()
    registry = createCommunityDbRegistry(new QueryClient(), "viewer")
    queryClient = registry.queryClient
  })
  afterEach(async () => {
    vi.useRealTimers()
    await act(async () => { await registry.cleanup() })
  })

  const mount = () => render(
    <QueryClientProvider client={queryClient}>
      <CommunityRuntimeProvider value={{ runtime: registry.runtime }}>
        <BotBusyStatus botId="b1" />
      </CommunityRuntimeProvider>
    </QueryClientProvider>,
  )

  it("renders nothing while idle and debounces a state that flips back within 200ms", () => {
    const view = mount()
    expect(view.container.querySelector("[data-bot-busy]")).toBeNull()

    act(() => applyBotBusyEvent(queryClient, busy(1, "thinking")))
    act(() => vi.advanceTimersByTime(100))
    act(() => applyBotBusyEvent(queryClient, busy(2, "idle")))
    act(() => vi.advanceTimersByTime(300))
    expect(view.container.querySelector("[data-bot-busy]")).toBeNull()

    act(() => applyBotBusyEvent(queryClient, busy(3, "tool_call", { tool: "read", target: "src/schema.ts" })))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy=tool_call]")).toHaveTextContent("reading src/schema.ts")
  })

  it("shows status unknown after 10s without a socket, then recovers on reconnect", () => {
    const view = mount()
    act(() => applyBotBusyEvent(queryClient, busy(1, "writing")))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy=writing]")).toHaveTextContent("writing…")

    const ws = registry.runtime.ws
    act(() => ws.actions.setConnectionStatus("reconnecting"))
    act(() => vi.advanceTimersByTime(9_000))
    expect(view.container.querySelector("[data-bot-busy=unknown]")).toBeNull()
    act(() => vi.advanceTimersByTime(1_000))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy=unknown]")).toHaveTextContent("status unknown")

    act(() => ws.actions.setConnectionStatus("connected"))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy=writing]")).not.toBeNull()
  })

  it("expires a busy state whose heartbeat stopped", () => {
    const view = mount()
    act(() => applyBotBusyEvent(queryClient, busy(1, "thinking")))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy=thinking]")).not.toBeNull()
    act(() => vi.advanceTimersByTime(15_000))
    act(() => vi.advanceTimersByTime(250))
    expect(view.container.querySelector("[data-bot-busy]")).toBeNull()
  })
})
