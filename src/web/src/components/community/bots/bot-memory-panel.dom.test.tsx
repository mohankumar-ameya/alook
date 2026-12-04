import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@/test/react-dom-harness"
import { BotDetailsDialog } from "./bot-details-dialog"
import { BotMemoryPanel, formatFileSize } from "./bot-memory-panel"

const apiFetchMock = vi.hoisted(() => vi.fn())
const identity = vi.hoisted(() => ({ current: undefined as undefined | Record<string, unknown> }))
vi.mock("@/lib/api/client", () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }))
vi.mock("@/lib/community-db/projections", () => ({
  useCanonicalCommunityIdentity: () => identity.current,
  useOptionalCommunityDbRegistry: () => ({ accountId: "owner_1" }),
}))
vi.mock("./bot-usage-panel", () => ({ BotUsagePanel: () => <div>usage panel</div> }))

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe("bot memory listing UI", () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
    identity.current = { kind: "bot", ownerUserId: "owner_1" }
  })

  it("shows machine, copyable path and a metadata table without contents", async () => {
    apiFetchMock.mockResolvedValue({
      machineNickname: "carepath-dev",
      machineHostname: "MOHANKUMAR",
      basePath: "/home/mohan/.alook/daemon/bot_1/",
      files: [
        { name: "memory.md", sizeBytes: 2341, modifiedAt: "2026-12-04T10:00:00.000Z" },
        { name: ".context_timeline/2026-12-04.jsonl", sizeBytes: 48234, modifiedAt: "2026-12-04T11:00:00.000Z" },
      ],
      truncated: false,
    })
    render(<QueryClientProvider client={client()}><BotMemoryPanel botId="bot_1" /></QueryClientProvider>)
    await waitFor(() => expect(screen.getByText("Memory files on carepath-dev")).toBeInTheDocument())
    expect(apiFetchMock.mock.calls[0]![0]).toBe("/api/community/bots/bot_1/memory-files")
    expect(document.querySelector("[data-bot-memory-path]")).toHaveTextContent("/home/mohan/.alook/daemon/bot_1/")
    expect(screen.getByRole("button", { name: "Copy path to clipboard" })).toBeInTheDocument()
    expect(screen.getByText("memory.md")).toBeInTheDocument()
    expect(screen.getByText("47.1 KB")).toBeInTheDocument()
    expect(screen.getByText(/Open on your machine to view contents/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /edit|delete|open|view file/i })).toBeNull()
  })

  it("offers the Memory tab only to the bot owner", () => {
    const view = render(<QueryClientProvider client={client()}><BotDetailsDialog bot={{ id: "bot_1", name: "Helper" }} open onOpenChange={() => {}} /></QueryClientProvider>)
    expect(screen.getByRole("tab", { name: "Memory" })).toBeInTheDocument()
    view.unmount()
    identity.current = { kind: "bot", ownerUserId: "someone_else" }
    render(<QueryClientProvider client={client()}><BotDetailsDialog bot={{ id: "bot_1", name: "Helper" }} open onOpenChange={() => {}} /></QueryClientProvider>)
    expect(screen.queryByRole("tab", { name: "Memory" })).toBeNull()
    expect(apiFetchMock).not.toHaveBeenCalled()
  })

  it("formats sizes in B, KB and MB", () => {
    expect([512, 2_341, 48_234, 3 * 1024 * 1024].map(formatFileSize)).toEqual(["512 B", "2.3 KB", "47.1 KB", "3 MB"])
  })
})
