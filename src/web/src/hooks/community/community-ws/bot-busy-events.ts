import type { CommunityBotBusy, CommunityBotContextUsage } from "@ameyateams/shared"
import { applyBotBusyEvent } from "@/lib/community/bot-busy"
import { applyBotContextUsageEvent } from "@/lib/community/bot-context"
import type { CommunityWsHandlerContext } from "./handler-context"

export function handleBotBusy(event: CommunityBotBusy, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyBotBusyEvent(queryClient, event)
}

export function handleBotContextUsage(event: CommunityBotContextUsage, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyBotContextUsageEvent(queryClient, event)
}
