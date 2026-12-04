import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const mockRequireChannelMember = vi.fn()
const mockListChannelTurnUsageSince = vi.fn()

vi.mock("@/lib/db", () => ({ getDb: vi.fn(() => ({})) }))
vi.mock("@/lib/community/permissions", () => ({
  requireChannelMember: (...args: unknown[]) => mockRequireChannelMember(...args),
}))
vi.mock("@ameyateams/shared", async () => {
  const actual = await vi.importActual<typeof import("@ameyateams/shared")>("@ameyateams/shared")
  return {
    ...actual,
    queries: {
      communityBotUsage: { listChannelTurnUsageSince: (...args: unknown[]) => mockListChannelTurnUsageSince(...args) },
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

const ctx = { params: Promise.resolve({ id: "c1" }) } as any

describe("GET /api/community/channels/[id]/usage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-04T15:00:00.000Z"))
    mockRequireChannelMember.mockResolvedValue({ ok: true })
  })

  it("is limited to channel members", async () => {
    mockRequireChannelMember.mockResolvedValue({ ok: false, error: "not a member", status: 403 })
    const res = await GET(new NextRequest("http://localhost/api/community/channels/c1/usage"), ctx)
    expect(res.status).toBe(403)
    expect(mockListChannelTurnUsageSince).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it("totals today's turns and returns recent message-linked turns for footnotes", async () => {
    const base = { botId: "b1", model: "claude-opus-4-7", inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, channelId: "c1", sessionId: null }
    mockListChannelTurnUsageSince.mockResolvedValue([
      { ...base, id: "t1", totalTokens: 45_000, lastMessageId: "m3", turnStartedAt: "2026-12-04T14:00:00.000Z", turnFinishedAt: "2026-12-04T14:00:10.000Z" },
      { ...base, id: "t2", totalTokens: 500, lastMessageId: null, turnStartedAt: "2026-12-04T13:00:00.000Z", turnFinishedAt: "2026-12-04T13:00:10.000Z" },
      { ...base, id: "t3", totalTokens: 9_000, lastMessageId: "m1", turnStartedAt: "2026-12-02T09:00:00.000Z", turnFinishedAt: "2026-12-02T09:00:10.000Z" },
    ])
    const res = await GET(new NextRequest("http://localhost/api/community/channels/c1/usage?tz=UTC"), ctx)
    const body = await res.json()
    expect(mockListChannelTurnUsageSince).toHaveBeenCalledWith(expect.anything(), "c1", "2026-11-27T15:00:00.000Z")
    expect(body.totals.total).toBe(45_500)
    expect(body.turns.map((turn: { id: string }) => turn.id)).toEqual(["t1", "t3"])
    vi.useRealTimers()
  })
})
