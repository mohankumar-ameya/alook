import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const mockGetBotOwnedBy = vi.fn()
const mockGetMachineByIdForUser = vi.fn()
const mockWsDoFetch = vi.fn()

vi.mock("@/lib/db", () => ({ getPrimaryDb: vi.fn(() => ({})) }))
vi.mock("@/lib/broadcast", () => ({ wsDoFetch: (...args: unknown[]) => mockWsDoFetch(...args) }))
vi.mock("@ameyateams/shared", async () => {
  const actual = await vi.importActual<typeof import("@ameyateams/shared")>("@ameyateams/shared")
  return {
    ...actual,
    queries: {
      communityBot: { getBotOwnedBy: (...args: unknown[]) => mockGetBotOwnedBy(...args) },
      communityMachine: { getMachineByIdForUser: (...args: unknown[]) => mockGetMachineByIdForUser(...args) },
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
const get = () => GET(new NextRequest("http://localhost/api/community/bots/bot_1/memory-files"), ctx)
const listing = {
  status: "complete",
  basePath: "/home/mohan/.alook/daemon/bot_1/",
  files: [{ name: "memory.md", sizeBytes: 2341, modifiedAt: "2026-12-04T10:00:00.000Z" }],
  truncated: false,
}

describe("GET /api/community/bots/[id]/memory-files", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetBotOwnedBy.mockResolvedValue({ id: "bot_1", machineId: "cm_1" })
    mockGetMachineByIdForUser.mockResolvedValue({ id: "cm_1", status: "online", nickname: "carepath-dev", hostname: "MOHANKUMAR", displayName: "MOHANKUMAR" })
    mockWsDoFetch.mockResolvedValue(Response.json({ sent: 1, unsupported: 0, result: listing }))
  })

  it("returns 404 for a non-owner without contacting the machine", async () => {
    mockGetBotOwnedBy.mockResolvedValue(null)
    const res = await get()
    expect(res.status).toBe(404)
    expect(mockGetBotOwnedBy).toHaveBeenCalledWith(expect.anything(), "bot_1", "u1")
    expect(mockWsDoFetch).not.toHaveBeenCalled()
  })

  it("proxies the owner request and returns metadata with the machine nickname", async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      machineNickname: "carepath-dev",
      machineHostname: "MOHANKUMAR",
      basePath: "/home/mohan/.alook/daemon/bot_1/",
      files: listing.files,
      truncated: false,
    })
    const [, path, init] = mockWsDoFetch.mock.calls[0]!
    expect(path).toBe("/community-machine/by-id/cm_1/memory-list")
    expect(JSON.parse(init.body)).toMatchObject({ botId: "bot_1" })
  })

  it("reports offline machines and daemons that need an update", async () => {
    mockGetMachineByIdForUser.mockResolvedValueOnce({ id: "cm_1", status: "offline", hostname: "h", displayName: "h" })
    expect(await (await get()).json()).toMatchObject({ code: "MACHINE_OFFLINE" })
    mockWsDoFetch.mockResolvedValueOnce(Response.json({ sent: 0, unsupported: 1 }))
    const upgrade = await get()
    expect(upgrade.status).toBe(409)
    expect(await upgrade.json()).toMatchObject({ code: "UPGRADE_REQUIRED" })
  })

  it("refuses a reply that tries to carry file contents", async () => {
    mockWsDoFetch.mockResolvedValue(Response.json({
      sent: 1, unsupported: 0,
      result: { ...listing, files: [{ ...listing.files[0], content: "secret" }] },
    }))
    const res = await get()
    expect(res.status).toBe(503)
    expect(JSON.stringify(await res.json())).not.toContain("secret")
  })
})
