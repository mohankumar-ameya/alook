import { describe, expect, it } from "vitest"
import { botBusyDisplay, botBusyLabel, mergeBotBusy, type BotBusyEntry } from "./bot-busy"

const event = (over: Partial<BotBusyEntry> = {}) => ({
  botId: "b1", seq: 5, state: "tool_call" as const, tool: null, target: null, at: "2026-12-04T00:00:00.000Z", ...over,
})

describe("mergeBotBusy", () => {
  it("keeps the owner detail when the redacted audience copy of the same seq arrives later", () => {
    const owner = mergeBotBusy(undefined, event({ tool: "read", target: "src/schema.ts" }), 1)!
    const merged = mergeBotBusy(owner, event(), 2)
    expect(merged).toMatchObject({ tool: "read", target: "src/schema.ts", receivedAt: 2 })
  })

  it("upgrades a redacted entry when the owner copy of the same seq arrives", () => {
    const audience = mergeBotBusy(undefined, event(), 1)!
    expect(mergeBotBusy(audience, event({ tool: "read", target: "a.ts" }), 2)).toMatchObject({ target: "a.ts" })
  })

  it("ignores older frames and removes the entry on idle", () => {
    const current = mergeBotBusy(undefined, event({ seq: 9, state: "writing" }), 1)!
    expect(mergeBotBusy(current, event({ seq: 8, state: "thinking" }), 2)).toBeUndefined()
    expect(mergeBotBusy(current, event({ seq: 10, state: "idle" }), 3)).toBeNull()
  })
})

describe("botBusyDisplay and label", () => {
  const entry = mergeBotBusy(undefined, event({ tool: "read", target: "src/schema.ts" }), 1)!

  it("shows full tool detail for the owner and a generic label for others", () => {
    expect(botBusyLabel(botBusyDisplay(entry, { expired: false, connectionUnknown: false }))).toBe("reading src/schema.ts")
    expect(botBusyLabel({ kind: "tool_call", tool: null, target: null })).toBe("running tool")
    expect(botBusyLabel({ kind: "writing" })).toBe("writing…")
    expect(botBusyLabel({ kind: "idle" })).toBeNull()
  })

  it("falls back to idle once stale and to unknown while the socket is down", () => {
    expect(botBusyDisplay(entry, { expired: true, connectionUnknown: false })).toEqual({ kind: "idle" })
    expect(botBusyDisplay(entry, { expired: false, connectionUnknown: true })).toEqual({ kind: "unknown" })
    expect(botBusyDisplay(undefined, { expired: false, connectionUnknown: true })).toEqual({ kind: "idle" })
  })
})
