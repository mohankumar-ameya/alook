import type { MemoryListCommand, MemoryListResult } from "@ameyateams/shared"
import type { WsDurableContext } from "./internal"

const PREFIX = "memory-list-wait:"
const RESULT_PREFIX = "memory-list-result:"
const MAX_PENDING = 16
const WAIT_MS = 15_000
const POLL_MS = 200

type Pending = { botId: string; expiresAt: number; completed?: boolean }
const resultKey = (requestId: string) => RESULT_PREFIX + requestId

/**
 * Same request/await shape as model discovery: the pending entry and the
 * daemon's reply live in DO storage (never in memory). The DO's input/output
 * gates serialize these storage calls, so no explicit transaction is needed.
 */
export async function waitForMemoryList(
  context: WsDurableContext,
  command: MemoryListCommand,
  dispatch: () => { sent: number; unsupported: number },
): Promise<{ sent: number; unsupported: number; result?: MemoryListResult }> {
  const storage = context.ctx.storage
  const key = PREFIX + command.requestId
  const now = Date.now()
  const entries = await storage.list<Pending>({ prefix: PREFIX })
  for (const [entryKey, pending] of entries) {
    if (pending.expiresAt <= now) {
      await storage.delete([entryKey, resultKey(entryKey.slice(PREFIX.length))])
      entries.delete(entryKey)
    }
  }
  if (entries.has(key) || entries.size >= MAX_PENDING) throw new Error("Memory listing is busy")
  await storage.put<Pending>(key, { botId: command.botId, expiresAt: now + WAIT_MS })
  try {
    const receipt = dispatch()
    if (receipt.sent === 0) return receipt
    while (Date.now() < now + WAIT_MS) {
      const pending = await storage.get<Pending>(key)
      if (!pending) break
      if (pending.completed) {
        const result = await storage.get<MemoryListResult>(resultKey(command.requestId))
        if (result) return { ...receipt, result }
        break
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    }
    return { ...receipt, result: { status: "error", code: "memory_list_timeout", message: "The machine did not answer in time" } }
  } finally {
    await storage.delete([key, resultKey(command.requestId)])
  }
}

export async function completeMemoryListWait(
  context: WsDurableContext,
  requestId: string,
  botId: string,
  result: MemoryListResult,
): Promise<void> {
  const storage = context.ctx.storage
  const key = PREFIX + requestId
  const pending = await storage.get<Pending>(key)
  if (!pending || pending.botId !== botId || pending.completed || pending.expiresAt <= Date.now()) return
  await storage.put(resultKey(requestId), result)
  await storage.put<Pending>(key, { ...pending, completed: true })
}
