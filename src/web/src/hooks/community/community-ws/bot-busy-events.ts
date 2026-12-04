import type { CommunityBotBusy, CommunityBotContextUsage, CommunityBotTurnUsage } from "@ameyateams/shared"
import { applyTurnUsageEvent } from "@/lib/community/bot-usage"
import { applyBotBusyEvent } from "@/lib/community/bot-busy"
import { applyBotContextUsageEvent } from "@/lib/community/bot-context"
import type { CommunityWsHandlerContext } from "./handler-context"

export function handleBotBusy(event: CommunityBotBusy, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyBotBusyEvent(queryClient, event)
}

export function handleBotContextUsage(event: CommunityBotContextUsage, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyBotContextUsageEvent(queryClient, event)
}

export function handleBotTurnUsage(event: CommunityBotTurnUsage, { queryClient }: Pick<CommunityWsHandlerContext, "queryClient">) {
  applyTurnUsageEvent(queryClient, event)
}
