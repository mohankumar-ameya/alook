import { describe, expect, it } from "vitest"
import { botContextUsageChanged, botContextUsageFromFrame, modelContextLimit } from "../src"

describe("modelContextLimit", () => {
  it("resolves known models across provider prefixes, date suffixes and long-context markers", () => {
    expect(modelContextLimit("claude-opus-4-7")).toBe(200_000)
    expect(modelContextLimit("anthropic/claude-sonnet-4-5-20250929")).toBe(200_000)
    expect(modelContextLimit("claude-sonnet-4-5[1m]")).toBe(1_000_000)
    expect(modelContextLimit("gpt-5-codex")).toBe(272_000)
  })

  it("returns null for unknown or missing models so the bar is hidden", () => {
    expect(modelContextLimit("some-new-model")).toBeNull()
    expect(modelContextLimit(null)).toBeNull()
  })
})

describe("context usage snapshots", () => {
  const frame = { type: "agent_context_usage" as const, agentId: "b1", sessionTokens: 178_234, limit: 200_000, percent: 89, aboutToCompact: true, model: "claude-opus-4-7", compactedAt: null }

  it("computes percent and the about-to-compact flag from tokens and limit", () => {
    expect(botContextUsageFromFrame(frame, "2026-01-01T00:00:00.000Z")).toMatchObject({ percent: 89, aboutToCompact: true })
    expect(botContextUsageFromFrame({ ...frame, sessionTokens: 100_000 }, "x")).toMatchObject({ percent: 50, aboutToCompact: false })
    expect(botContextUsageFromFrame({ ...frame, limit: null }, "x")).toMatchObject({ percent: null, aboutToCompact: false })
  })

  it("only reports a change on a percent move, compaction, model change or staleness", () => {
    const prior = botContextUsageFromFrame(frame, "2026-01-01T00:00:00.000Z")
    expect(botContextUsageChanged(undefined, prior)).toBe(true)
    expect(botContextUsageChanged(prior, { ...prior, sessionTokens: prior.sessionTokens + 50, at: "2026-01-01T00:00:05.000Z" })).toBe(false)
    expect(botContextUsageChanged(prior, { ...prior, percent: 90 })).toBe(true)
    expect(botContextUsageChanged(prior, { ...prior, compactedAt: "2026-01-01T00:00:06.000Z" })).toBe(true)
    expect(botContextUsageChanged(prior, { ...prior, at: "2026-01-01T00:00:31.000Z" })).toBe(true)
  })
})
