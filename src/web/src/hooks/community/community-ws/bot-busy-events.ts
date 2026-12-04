import type { CommunityBotBusy } from "@ameyateams/shared"
import { applyBotBusyEvent } from "@/lib/community/bot-busy"
import type { CommunityWsHandlerContext } from "./handler-context"

export function handleBotBusy(event: CommunityBotBusy, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyBotBusyEvent(queryClient, event)
}
