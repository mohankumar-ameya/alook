import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render } from "@/test/react-dom-harness"
import { BotContextBar } from "./bot-context-bar"

const usage = (over: Record<string, unknown> = {}) => ({
  sessionTokens: 178_234, limit: 200_000, percent: 89, aboutToCompact: true,
  model: "claude-opus-4-7", compactedAt: null as string | null, at: "2026-12-04T10:00:00.000Z", ...over,
})

describe("BotContextBar", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-04T10:00:00.000Z"))
  })
  afterEach(() => vi.useRealTimers())

  it("renders tokens over limit with the amber level and a compacting-soon note", () => {
    const view = render(<BotContextBar usage={usage()} />)
    expect(view.getByRole("meter")).toHaveAttribute("aria-valuetext", "178,234 / 200,000 tokens (89%)")
    expect(view.getByRole("meter")).toHaveAttribute("data-bot-context-level", "warn")
    expect(view.container).toHaveTextContent("178k / 200k")
    expect(view.container).toHaveTextContent("compacting soon")
  })

  it("uses the critical level with a warning icon at 90% and green below 70%", () => {
    const critical = render(<BotContextBar usage={usage({ sessionTokens: 190_000, percent: 95 })} />)
    expect(critical.getByRole("meter")).toHaveAttribute("data-bot-context-level", "critical")
    expect(critical.container.querySelector("svg")).not.toBeNull()
    critical.unmount()
    const ok = render(<BotContextBar usage={usage({ sessionTokens: 20_000, percent: 10, aboutToCompact: false })} />)
    expect(ok.getByRole("meter")).toHaveAttribute("data-bot-context-level", "ok")
    expect(ok.container).not.toHaveTextContent("compacting soon")
  })

  it("is hidden for models without a known limit", () => {
    const view = render(<BotContextBar usage={usage({ limit: null, percent: null })} />)
    expect(view.container.querySelector("[data-bot-context-bar]")).toBeNull()
  })

  it("flashes just compacted for about three seconds after a compaction", () => {
    const view = render(<BotContextBar usage={usage({ compactedAt: "2026-12-04T10:00:00.000Z", sessionTokens: 40_000, percent: 20 })} />)
    act(() => vi.advanceTimersByTime(10))
    expect(view.container.querySelector("[data-bot-context-compacted]")).toHaveTextContent("just compacted")
    act(() => vi.advanceTimersByTime(3_000))
    expect(view.container.querySelector("[data-bot-context-compacted]")).toBeNull()
  })
})
