import { HostMemoryListFrameSchema } from "@ameyateams/shared"
import type { CommunityMachineIdentity, WsDurableContext } from "./internal"
import { completeMemoryListWait } from "./memory-list-wait"

/** Daemon reply to `memory:list`; only completes a wait this DO started. */
export async function handleMemoryListFrame(
  context: WsDurableContext,
  parsed: unknown,
  _identity: CommunityMachineIdentity,
): Promise<boolean> {
  if (!parsed || typeof parsed !== "object" || (parsed as { type?: unknown }).type !== "memory_list") return false
  const frame = HostMemoryListFrameSchema.safeParse(parsed)
  if (!frame.success) return true
  await completeMemoryListWait(context, frame.data.requestId, frame.data.botId, frame.data.result)
  return true
}
