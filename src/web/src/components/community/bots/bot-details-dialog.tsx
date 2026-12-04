"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { BotSummary } from "@/lib/community/bots"
import { BotMemoryPanel, useBotOwnedByViewer } from "./bot-memory-panel"
import { BotUsagePanel } from "./bot-usage-panel"

function BotDetailsTabs({ botId }: { botId: string }) {
  const showMemory = useBotOwnedByViewer(botId)
  return (
    <Tabs defaultValue="usage" className="flex min-h-0 flex-1 flex-col gap-4">
      <TabsList aria-label="Bot details" className="w-fit shrink-0">
        <TabsTrigger value="usage" className="min-h-11 px-4 sm:min-h-8">Usage</TabsTrigger>
        {showMemory && <TabsTrigger value="memory" className="min-h-11 px-4 sm:min-h-8">Memory</TabsTrigger>}
      </TabsList>
      <ScrollArea className="min-h-0 flex-1">
        <TabsContent value="usage"><BotUsagePanel botId={botId} /></TabsContent>
        {showMemory && <TabsContent value="memory"><BotMemoryPanel botId={botId} /></TabsContent>}
      </ScrollArea>
    </Tabs>
  )
}

export function BotDetailsDialog({ bot, open, onOpenChange }: {
  bot: Pick<BotSummary, "id" | "name"> | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!bot) return null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-bot-details-dialog className="flex max-h-[85vh] flex-col gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="truncate">{bot.name}</DialogTitle>
          <DialogDescription>Token usage and memory for this bot. Tokens only — no cost estimates.</DialogDescription>
        </DialogHeader>
        <BotDetailsTabs botId={bot.id} />
      </DialogContent>
    </Dialog>
  )
}
