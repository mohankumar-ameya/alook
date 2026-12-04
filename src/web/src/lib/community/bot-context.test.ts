import { describe, expect, it } from "vitest"
import { contextLevel, contextUsageShortLabel, contextUsageTooltip, newerContextUsage } from "./bot-context"
import { formatTokenCount, formatTokenCountExact } from "./token-format"

const usage = (over: Record<string, unknown> = {}) => ({
  sessionTokens: 178_234, limit: 200_000, percent: 89, aboutToCompact: true,
  model: "claude-opus-4-7", compactedAt: null, at: "2026-12-04T10:00:00.000Z", ...over,
})

describe("token formatting", () => {
  it("formats compact and exact counts", () => {
    expect([950, 2_300, 12_400, 45_000, 178_234, 1_200_000].map(formatTokenCount)).toEqual(["950", "2.3k", "12.4k", "45k", "178k", "1.2M"])
    expect(formatTokenCountExact(178_234)).toBe("178,234")
  })
})

describe("context bar helpers", () => {
  it("maps percent to green / amber / orange levels", () => {
    expect([0, 69, 70, 89, 90, 100].map(contextLevel)).toEqual(["ok", "ok", "warn", "warn", "critical", "critical"])
  })

  it("labels the bar and tooltip, and hides both for models without a limit", () => {
    expect(contextUsageShortLabel(usage())).toBe("178k / 200k")
    expect(contextUsageTooltip(usage())).toBe("178,234 / 200,000 tokens (89%)")
    expect(contextUsageTooltip(usage({ limit: null, percent: null }))).toBeNull()
  })

  it("prefers whichever of the list seed and live snapshot is newer", () => {
    const seed = usage({ at: "2026-12-04T10:00:00.000Z" })
    const live = usage({ at: "2026-12-04T10:00:05.000Z", percent: 91 })
    expect(newerContextUsage(seed, live)).toBe(live)
    expect(newerContextUsage({ ...seed, at: "2026-12-04T11:00:00.000Z" }, live)).toMatchObject({ percent: 89 })
    expect(newerContextUsage(null, undefined)).toBeNull()
  })
})
