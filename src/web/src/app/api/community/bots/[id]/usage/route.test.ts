import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const mockGetBotOwnedBy = vi.fn()
const mockListBotTurnUsageSince = vi.fn()

vi.mock("@/lib/db", () => ({ getDb: vi.fn(() => ({})) }))
vi.mock("@ameyateams/shared", async () => {
  const actual = await vi.importActual<typeof import("@ameyateams/shared")>("@ameyateams/shared")
  return {
    ...actual,
    queries: {
      communityBot: { getBotOwnedBy: (...args: unknown[]) => mockGetBotOwnedBy(...args) },
      communityBotUsage: { listBotTurnUsageSince: (...args: unknown[]) => mockListBotTurnUsageSince(...args) },
    },
  }
})
vi.mock("@/lib/middleware/auth", () => ({
  humanAuthPolicy: { resolve: async () => ({ context: { env: { DB: {} }, userId: "u1", email: "u@example.com" } }) },
}))
vi.mock("@/lib/middleware/helpers", () => {
  const { NextResponse } = require("next/server")
  return {
    writeJSON: (data: unknown, status = 200) => NextResponse.json(data, { status }),
    writeError: (message: string, status: number) => NextResponse.json({ error: message }, { status }),
  }
})

import { GET } from "./route"

const ctx = { params: Promise.resolve({ id: "bot_1" }) } as any
const get = (query = "") => GET(new NextRequest(`http://localhost/api/community/bots/bot_1/usage${query}`), ctx)

const turn = (over: Record<string, unknown> = {}) => ({
  id: "btu_1", botId: "bot_1", model: "claude-opus-4-7", inputTokens: 100, outputTokens: 900, cacheReadTokens: 1_200,
  cacheCreationTokens: 100, totalTokens: 2_300, lastMessageId: "m1", channelId: "c1", sessionId: "s1",
  turnStartedAt: "2026-12-04T10:00:00.000Z", turnFinishedAt: "2026-12-04T10:00:30.000Z", ...over,
})

describe("GET /api/community/bots/[id]/usage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetBotOwnedBy.mockResolvedValue({ id: "bot_1" })
    mockListBotTurnUsageSince.mockResolvedValue([
      turn(),
      turn({ id: "btu_2", model: "claude-sonnet-5-5", inputTokens: 10, outputTokens: 90, cacheReadTokens: 0, cacheCreationTokens: 0, totalTokens: 100, sessionId: "s2", turnStartedAt: "2026-12-04T12:00:00.000Z", turnFinishedAt: "2026-12-04T12:00:05.000Z" }),
    ])
  })

  it("returns 404 without reading usage when the caller does not own the bot", async () => {
    mockGetBotOwnedBy.mockResolvedValue(null)
    const res = await get()
    expect(res.status).toBe(404)
    expect(mockGetBotOwnedBy).toHaveBeenCalledWith(expect.anything(), "bot_1", "u1")
    expect(mockListBotTurnUsageSince).not.toHaveBeenCalled()
  })

  it("aggregates totals, per-model, timeline and sessions for the owner", async () => {
    const res = await get("?period=week&group=day&tz=UTC")
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.totals).toEqual({ input: 110, output: 990, cacheRead: 1_200, cacheCreation: 100, total: 2_400, turns: 2 })
    expect(body.byModel.map((row: { model: string }) => row.model)).toEqual(["claude-opus-4-7", "claude-sonnet-5-5"])
    expect(body.timeline).toEqual([{ period: "2026-12-04", tokens: 2_400 }])
    expect(body.sessions.map((row: { sessionId: string }) => row.sessionId)).toEqual(["s2", "s1"])
    expect(body).not.toHaveProperty("cost")
  })

  it("rejects unknown periods, groups and time zones", async () => {
    expect((await get("?period=year")).status).toBe(400)
    expect((await get("?group=minute")).status).toBe(400)
    expect((await get("?tz=Mars/Base")).status).toBe(400)
  })
})
