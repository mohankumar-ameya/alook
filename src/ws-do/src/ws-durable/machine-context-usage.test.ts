import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createMockWebSocket } from "../__mocks__/cf"
import {
  cleanupHarness,
  createDO,
  mockGetBotBinding,
  mockGetFriendUserIds,
  mockSetBotContextUsage,
  mockStubFetch,
  resetHarness,
} from "./test-harness"

function machineSocket() {
  const ws = createMockWebSocket()
  ws.serializeAttachment({ type: "community-machine", machineId: "cm_1", userId: "u_1", authenticated: true })
  return ws
}

const frame = (sessionTokens: number, extra: Record<string, unknown> = {}) => JSON.stringify({
  type: "agent_context_usage", agentId: "bot_1", sessionTokens, limit: 200_000,
  percent: Math.round((sessionTokens / 200_000) * 100), aboutToCompact: sessionTokens > 170_000,
  model: "claude-opus-4-7", compactedAt: null, ...extra,
})

async function contextBroadcasts() {
  const requests = mockStubFetch.mock.calls
    .map((call: any[]) => call[0] as Request)
    .filter((request) => request.url.endsWith("/community-broadcast"))
  const bodies = await Promise.all(requests.map((request) => request.clone().json() as Promise<Record<string, any>>))
  return bodies.filter((body) => body.type === "community:bot.context_usage")
}

describe("community-machine — agent_context_usage frame", () => {
  beforeEach(() => {
    resetHarness()
    mockStubFetch.mockClear()
    mockSetBotContextUsage.mockClear()
    mockGetFriendUserIds.mockResolvedValue(["viewer-1"])
  })
  afterEach(() => cleanupHarness())

  it("stores, mirrors and broadcasts the first snapshot, then skips sub-percent changes", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockGetBotBinding.mockResolvedValue({ machineId: "cm_1", runtime: "claude" })

    await durable.webSocketMessage(machineSocket() as any, frame(178_234))
    expect(store.get("bot-context:bot_1")).toMatchObject({ sessionTokens: 178_234, percent: 89, aboutToCompact: true })
    expect(mockSetBotContextUsage).toHaveBeenCalledWith(expect.anything(), "bot_1", "cm_1", expect.objectContaining({ percent: 89 }))
    expect((await contextBroadcasts())[0]).toMatchObject({ botId: "bot_1", usage: { percent: 89, limit: 200_000 } })

    mockStubFetch.mockClear()
    await durable.webSocketMessage(machineSocket() as any, frame(178_400))
    expect(mockSetBotContextUsage).toHaveBeenCalledTimes(1)
    expect(await contextBroadcasts()).toHaveLength(0)

    await durable.webSocketMessage(machineSocket() as any, frame(178_400, { compactedAt: "2026-12-04T10:00:00.000Z" }))
    expect(mockSetBotContextUsage).toHaveBeenCalledTimes(2)
  })

  it("drops a frame for a bot bound to another machine", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockGetBotBinding.mockResolvedValue({ machineId: "cm_OTHER", runtime: "claude" })

    await durable.webSocketMessage(machineSocket() as any, frame(10_000))
    expect(store.has("bot-context:bot_1")).toBe(false)
    expect(mockSetBotContextUsage).not.toHaveBeenCalled()
  })
})
