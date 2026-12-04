import { describe, expect, it } from "vitest"
import { mergeTurnIntoChannelUsage, turnFootnote } from "./bot-usage"
import { formatModelShortLabel } from "./model-label"
import { formatTokenCount } from "./token-format"

const turn = (over: Record<string, unknown> = {}) => ({
  id: "t1", botId: "b1", model: "claude-opus-4-7", inputTokens: 100, outputTokens: 900, cacheReadTokens: 1_200,
  cacheCreationTokens: 100, totalTokens: 2_300, lastMessageId: "m1", channelId: "c1", sessionId: null,
  turnStartedAt: "2026-12-04T10:00:00.000Z", turnFinishedAt: "2026-12-04T10:00:05.000Z", ...over,
})

describe("channel usage live merge", () => {
  const report = { since: "2026-12-04T00:00:00.000Z", totals: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0, total: 1_000, turns: 1 }, turns: [] }

  it("adds today's turn to the total and its footnote once", () => {
    const merged = mergeTurnIntoChannelUsage(report, turn())
    expect(merged.totals).toMatchObject({ total: 3_300, turns: 2 })
    expect(merged.turns.map((row) => row.id)).toEqual(["t1"])
    expect(mergeTurnIntoChannelUsage(merged, turn())).toBe(merged)
  })

  it("keeps message-less turns out of footnotes", () => {
    expect(mergeTurnIntoChannelUsage(report, turn({ lastMessageId: null })).turns).toHaveLength(0)
  })
})

describe("model labels and footnotes", () => {
  it("shortens known model ids", () => {
    expect(formatModelShortLabel("claude-opus-4-7")).toBe("Opus 4.7")
    expect(formatModelShortLabel("claude-sonnet-5-5-20261001")).toBe("Sonnet 5.5")
    expect(formatModelShortLabel("claude-opus-4-7", { withVersion: false })).toBe("Opus")
    expect(formatModelShortLabel("gpt-5-codex")).toBe("gpt-5-codex")
    expect(formatModelShortLabel(null)).toBeNull()
  })

  it("formats the footnote as tokens and model", () => {
    expect(turnFootnote(turn(), formatTokenCount)).toBe("2.3k tokens · Opus 4.7")
    expect(turnFootnote(turn({ model: null }), formatTokenCount)).toBe("2.3k tokens")
  })
})
