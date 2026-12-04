import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createMockWebSocket } from "../__mocks__/cf"
import { cleanupHarness, createDO, resetHarness } from "./test-harness"

const listing = {
  status: "complete",
  basePath: "/home/mohan/.alook/daemon/bot_1/",
  files: [{ name: "memory.md", sizeBytes: 2341, modifiedAt: "2026-12-04T10:00:00.000Z" }],
  truncated: false,
}

describe("community-machine — memory listing round trip", () => {
  beforeEach(() => resetHarness())
  afterEach(() => cleanupHarness())

  it("sends memory:list to a capable daemon and returns its metadata-only reply", async () => {
    const { durable, store, getWebSockets } = createDO()
    store.set("community-machine-identity", { userId: "u_1", machineId: "cm_1", credentialHash: "0".repeat(64) })
    const socket = createMockWebSocket()
    socket.serializeAttachment({ type: "community-machine", authenticated: true, machineId: "cm_1", userId: "u_1", memoryList: true })
    getWebSockets.mockReturnValue([socket])
    socket.send.mockImplementation((raw: string) => {
      const command = JSON.parse(raw) as { type: string; requestId: string; botId: string }
      expect(command).toEqual({ type: "memory:list", requestId: "req_1", botId: "bot_1" })
      queueMicrotask(() => {
        void durable.webSocketMessage(socket as any, JSON.stringify({ type: "memory_list", requestId: "req_1", botId: "bot_1", result: listing }))
      })
    })

    const response = await durable.fetch(new Request("http://internal/memory-list", {
      method: "POST",
      body: JSON.stringify({ type: "memory:list", requestId: "req_1", botId: "bot_1" }),
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ sent: 1, unsupported: 0, result: listing })
    expect([...store.keys()].some((key) => key.startsWith("memory-list-"))).toBe(false)
  })

  it("reports an older daemon without the capability as unsupported and never sends", async () => {
    const { durable, getWebSockets } = createDO()
    const socket = createMockWebSocket()
    socket.serializeAttachment({ type: "community-machine", authenticated: true, machineId: "cm_1", userId: "u_1" })
    getWebSockets.mockReturnValue([socket])

    const response = await durable.fetch(new Request("http://internal/memory-list", {
      method: "POST",
      body: JSON.stringify({ type: "memory:list", requestId: "req_2", botId: "bot_1" }),
    }))

    expect(await response.json()).toEqual({ sent: 0, unsupported: 1 })
    expect(socket.send).not.toHaveBeenCalled()
  })

  it("rejects path-like bot ids before dispatch", async () => {
    const { durable, getWebSockets } = createDO()
    const socket = createMockWebSocket()
    socket.serializeAttachment({ type: "community-machine", authenticated: true, machineId: "cm_1", userId: "u_1", memoryList: true })
    getWebSockets.mockReturnValue([socket])

    const response = await durable.fetch(new Request("http://internal/memory-list", {
      method: "POST",
      body: JSON.stringify({ type: "memory:list", requestId: "req_3", botId: "../etc" }),
    }))

    expect(response.status).toBe(400)
    expect(socket.send).not.toHaveBeenCalled()
  })
})
