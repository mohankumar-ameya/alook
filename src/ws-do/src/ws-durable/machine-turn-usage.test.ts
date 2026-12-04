import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createMockWebSocket } from "../__mocks__/cf"
import {
  cleanupHarness,
  createDO,
  mockAddTurnToDailyUsage,
  mockFindLastBotMessageInTurn,
  mockGetBotBinding,
  mockGetChannelForMember,
  mockAreFriends,
  mockGetChannelType,
  mockGetDMPeer,
  mockInsertBotTurnUsage,
  mockIsBlocked,
  mockListChannelMemberUserIds,
  mockStubFetch,
  resetHarness,
} from "./test-harness"

function machineSocket() {
  const ws = createMockWebSocket()
  ws.serializeAttachment({ type: "community-machine", machineId: "cm_1", userId: "u_1", authenticated: true })
  return ws
}

const frame = (over: Record<string, unknown> = {}) => JSON.stringify({
  type: "bot_turn_usage", agentId: "bot_1", turnId: "turn_1", sessionId: "s1", model: "claude-opus-4-7",
  inputTokens: 100, outputTokens: 900, cacheReadTokens: 1_200, cacheCreationTokens: 100,
  startedAt: "2026-12-04T10:00:00.000Z", finishedAt: "2026-12-04T10:00:30.000Z", day: "2026-12-04", channelId: "dm_1",
  ...over,
})

const summary = (over: Record<string, unknown> = {}) => ({
  id: "btu_1", botId: "bot_1", model: "claude-opus-4-7", inputTokens: 100, outputTokens: 900, cacheReadTokens: 1_200,
  cacheCreationTokens: 100, totalTokens: 2_300, lastMessageId: "m_9", channelId: "dm_1", sessionId: "s1",
  turnStartedAt: "2026-12-04T10:00:00.000Z", turnFinishedAt: "2026-12-04T10:00:30.000Z", ...over,
})

async function turnPushes() {
  const requests = mockStubFetch.mock.calls.map((call: any[]) => call[0] as Request)
  const bodies = await Promise.all(requests.map((request) => request.clone().text()))
  return bodies.filter((body) => body.includes("community:bot.turn_usage"))
}

describe("community-machine — bot_turn_usage frame", () => {
  beforeEach(() => {
    resetHarness()
    mockStubFetch.mockClear()
    mockInsertBotTurnUsage.mockReset()
    mockAddTurnToDailyUsage.mockClear()
    mockFindLastBotMessageInTurn.mockReset().mockResolvedValue("m_9")
    mockGetBotBinding.mockResolvedValue({ machineId: "cm_1", runtime: "claude" })
    mockGetChannelForMember.mockResolvedValue({ id: "dm_1", serverId: null, type: "dm" })
    mockGetChannelType.mockResolvedValue("dm")
    mockListChannelMemberUserIds.mockResolvedValue(["bot_1", "peer_1"])
    mockGetDMPeer.mockResolvedValue({ otherUserId: "peer_1" })
    mockIsBlocked.mockResolvedValue(false)
    mockAreFriends.mockResolvedValue(true)
  })
  afterEach(() => cleanupHarness())

  it("links the last bot message in the turn window, stores the turn, rolls up daily and pushes to the channel", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockInsertBotTurnUsage.mockResolvedValue(summary())

    await durable.webSocketMessage(machineSocket() as any, frame())

    expect(mockFindLastBotMessageInTurn).toHaveBeenCalledWith(expect.anything(), {
      channelId: "dm_1", botId: "bot_1", since: "2026-12-04T09:59:55.000Z", until: "2026-12-04T10:00:35.000Z",
    })
    expect(mockInsertBotTurnUsage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      agentId: "bot_1", turnId: "turn_1", machineId: "cm_1", lastMessageId: "m_9", cacheReadTokens: 1_200,
    }))
    expect(mockAddTurnToDailyUsage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      botId: "bot_1", day: "2026-12-04", model: "claude-opus-4-7", cacheReadTokens: 1_200, cacheCreationTokens: 100,
    }))
    const pushes = await turnPushes()
    expect(pushes).toHaveLength(1)
    expect(JSON.parse(pushes[0]!)).toMatchObject({ type: "community:bot.turn_usage", botId: "bot_1", turn: { lastMessageId: "m_9", totalTokens: 2_300 } })
  })

  it("does not double count a replayed turn", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockInsertBotTurnUsage.mockResolvedValue(null)

    await durable.webSocketMessage(machineSocket() as any, frame())

    expect(mockAddTurnToDailyUsage).not.toHaveBeenCalled()
    expect(await turnPushes()).toHaveLength(0)
  })

  it("throttles live pushes to one per bot per 500ms", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockInsertBotTurnUsage.mockResolvedValueOnce(summary()).mockResolvedValueOnce(summary({ id: "btu_2" }))

    await durable.webSocketMessage(machineSocket() as any, frame())
    await durable.webSocketMessage(machineSocket() as any, frame({ turnId: "turn_2" }))

    expect(mockAddTurnToDailyUsage).toHaveBeenCalledTimes(2)
    expect(await turnPushes()).toHaveLength(1)
  })

  it("stores channel-less turns without a lookup or push", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockInsertBotTurnUsage.mockResolvedValue(summary({ channelId: null, lastMessageId: null }))

    await durable.webSocketMessage(machineSocket() as any, frame({ channelId: null }))

    expect(mockFindLastBotMessageInTurn).not.toHaveBeenCalled()
    expect(mockInsertBotTurnUsage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ lastMessageId: null }))
    expect(await turnPushes()).toHaveLength(0)
  })
})
