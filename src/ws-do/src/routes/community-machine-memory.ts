import { createDb, MemoryListRequestSchema, MemoryListResultSchema, queries } from "@ameyateams/shared"
import { readBoundedJsonRequest } from "../community-browser-event-ingress"
import { decodePathSegment, type RouterContext } from "../router-context"

/** Worker → machine DO bridge for the owner memory listing (metadata only). */
export async function handleMachineMemory({ request, env, url }: RouterContext): Promise<Response | null> {
  const match = url.pathname.match(/^\/community-machine\/by-id\/([^/]+)\/memory-list$/)
  if (!match || request.method !== "POST") return null
  const machineId = decodePathSegment(match[1])
  if (!machineId) return Response.json({ error: "invalid machineId" }, { status: 400 })
  const input = await readBoundedJsonRequest(request, 1024)
  const payload = MemoryListRequestSchema.safeParse(input.ok ? input.value : null)
  if (!payload.success) return Response.json({ error: "invalid request" }, { status: 400 })
  try {
    const doNames = await queries.communityMachine.getActiveDoNamesForMachine(createDb(env.DB), machineId)
    let unsupported = 0
    for (const name of doNames) {
      const stub = env.WS_DO.get(env.WS_DO.idFromName("community-machine:" + name))
      const response = await stub.fetch(new Request("http://internal/memory-list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "memory:list", ...payload.data }),
      }))
      if (!response.ok) throw new Error("dispatch failed")
      const receipt = await response.json() as { sent?: unknown; unsupported?: unknown; result?: unknown }
      if (typeof receipt.unsupported === "number") unsupported += receipt.unsupported
      if (typeof receipt.sent === "number" && receipt.sent > 0) {
        const result = MemoryListResultSchema.safeParse(receipt.result)
        if (!result.success) throw new Error("invalid memory list result")
        return Response.json({ sent: receipt.sent, unsupported, result: result.data })
      }
    }
    return Response.json({ sent: 0, unsupported })
  } catch {
    return Response.json({ error: "memory listing unavailable" }, { status: 503 })
  }
}
