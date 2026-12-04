import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createMockWebSocket } from "../__mocks__/cf"
import {
  cleanupHarness,
  createDO,
  mockGetBotBindingWithOwner,
  mockGetFriendUserIds,
  mockStubFetch,
  resetHarness,
} from "./test-harness"

function machineSocket() {
  const ws = createMockWebSocket()
  ws.serializeAttachment({ type: "community-machine", machineId: "cm_1", userId: "u_1", authenticated: true })
  return ws
}

async function broadcastBodies() {
  const requests = mockStubFetch.mock.calls
    .map((call: any[]) => call[0] as Request)
    .filter((request) => request.url.endsWith("/community-broadcast"))
  return Promise.all(requests.map((request) => request.clone().json() as Promise<Record<string, unknown>>))
}

describe("community-machine — agent_busy frame", () => {
  beforeEach(() => {
    resetHarness()
    mockStubFetch.mockClear()
    mockGetFriendUserIds.mockResolvedValue(["viewer-1"])
  })
  afterEach(() => cleanupHarness())

  it("stores the snapshot, sends the audience a redacted state and the owner the tool detail", async () => {
    const { durable, store, env } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockGetBotBindingWithOwner.mockResolvedValue({
      machineId: "cm_1", ownerUserId: "owner_1", runtime: "claude", name: "Bot", discriminator: "0007", isActive: true,
    })

    await durable.webSocketMessage(machineSocket() as any, JSON.stringify({
      type: "agent_busy", agentId: "bot_1", seq: 10, state: "tool_call", tool: "read", target: "src/schema.ts",
    }))

    expect(store.get("bot-busy:bot_1")).toMatchObject({ botId: "bot_1", seq: 10, state: "tool_call", target: "src/schema.ts" })
    const bodies = await broadcastBodies()
    const busy = bodies.filter((body) => body.type === "community:bot.busy")
    expect(busy.some((body) => body.tool === null && body.target === null && body.state === "tool_call")).toBe(true)
    expect(busy.filter((body) => body.target === "src/schema.ts")).toHaveLength(1)
    expect(env.WS_DO.idFromName).toHaveBeenCalledWith("user:owner_1")
  })

  it("clears the snapshot on idle and never sends the owner-only copy", async () => {
    const { durable, store, env } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    store.set("bot-busy:bot_1", { botId: "bot_1", seq: 1, state: "thinking", tool: null, target: null, at: "x" })
    mockGetBotBindingWithOwner.mockResolvedValue({
      machineId: "cm_1", ownerUserId: "owner_1", runtime: "claude", name: "Bot", discriminator: "0007", isActive: true,
    })

    await durable.webSocketMessage(machineSocket() as any, JSON.stringify({ type: "agent_busy", agentId: "bot_1", seq: 11, state: "idle" }))

    expect(store.has("bot-busy:bot_1")).toBe(false)
    const busy = (await broadcastBodies()).filter((body) => body.type === "community:bot.busy")
    expect(busy.length).toBeGreaterThan(0)
    expect(busy.every((body) => body.state === "idle" && body.target === null)).toBe(true)
    expect(env.WS_DO.idFromName).not.toHaveBeenCalledWith("user:owner_1")
  })

  it("drops a frame for a bot bound to another machine", async () => {
    const { durable, store } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    mockGetBotBindingWithOwner.mockResolvedValue({
      machineId: "cm_OTHER", ownerUserId: "owner_1", runtime: "claude", name: "Bot", discriminator: "0007", isActive: true,
    })

    await durable.webSocketMessage(machineSocket() as any, JSON.stringify({ type: "agent_busy", agentId: "bot_1", seq: 1, state: "thinking" }))

    expect(store.has("bot-busy:bot_1")).toBe(false)
    expect(mockStubFetch).not.toHaveBeenCalled()
  })
})
