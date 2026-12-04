import { nanoid } from "nanoid"
import { MemoryListResultSchema, queries, type BotMemoryFilesResponse } from "@ameyateams/shared"
import { wsDoFetch } from "@/lib/broadcast"
import { getPrimaryDb } from "@/lib/db"
import { withAuth } from "@/lib/middleware/auth-policy"
import { humanAuthPolicy } from "@/lib/middleware/auth"
import { writeError, writeJSON } from "@/lib/middleware/helpers"

/**
 * Owner-only listing of the bot's memory files on its machine: names, sizes
 * and modification times. Never returns contents. A caller who does not own
 * the bot gets 404 so the bot's existence is not revealed.
 */
export const GET = withAuth(humanAuthPolicy, async (_req, ctx) => {
  const id = ctx.params?.id as string
  const db = getPrimaryDb(ctx.env.DB)
  const bot = await queries.communityBot.getBotOwnedBy(db, id, ctx.userId)
  if (!bot?.machineId) return writeError("bot not found", 404)
  const machine = await queries.communityMachine.getMachineByIdForUser(db, ctx.userId, bot.machineId)
  if (!machine) return writeError("bot not found", 404)
  if (machine.status !== "online") {
    return writeJSON({ error: "The bot's machine is offline — start it to list memory files", code: "MACHINE_OFFLINE" }, 409)
  }

  try {
    const response = await wsDoFetch(ctx.env, `/community-machine/by-id/${encodeURIComponent(bot.machineId)}/memory-list`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId: nanoid(), botId: id }),
    })
    if (!response.ok) return writeError("memory listing unavailable", 503)
    const receipt = await response.json() as { sent?: unknown; unsupported?: unknown; result?: unknown }
    if (typeof receipt.sent !== "number" || receipt.sent === 0) {
      return typeof receipt.unsupported === "number" && receipt.unsupported > 0
        ? writeJSON({ error: "Update the daemon on this machine to list memory files", code: "UPGRADE_REQUIRED" }, 409)
        : writeJSON({ error: "The bot's machine is offline — start it to list memory files", code: "MACHINE_OFFLINE" }, 409)
    }
    const result = MemoryListResultSchema.safeParse(receipt.result)
    if (!result.success) return writeError("memory listing unavailable", 503)
    if (result.data.status === "error") return writeJSON({ error: result.data.message, code: result.data.code }, 502)
    const body: BotMemoryFilesResponse = {
      machineNickname: machine.nickname ?? null,
      machineHostname: machine.hostname || machine.displayName,
      basePath: result.data.basePath,
      files: result.data.files,
      truncated: result.data.truncated,
    }
    return writeJSON(body)
  } catch {
    return writeError("memory listing unavailable", 503)
  }
})
