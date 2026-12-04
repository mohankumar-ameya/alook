"use client"

import type { ReactNode } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { BotSummary } from "@/lib/community/bots"
import { BotUsagePanel } from "./bot-usage-panel"

export type BotDetailsTab = { value: string; label: string; content: ReactNode }

export function BotDetailsDialog({ bot, open, onOpenChange, extraTabs = [] }: {
  bot: Pick<BotSummary, "id" | "name"> | null
  open: boolean
  onOpenChange: (open: boolean) => void
  extraTabs?: BotDetailsTab[]
}) {
  if (!bot) return null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-bot-details-dialog className="flex max-h-[85vh] flex-col gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="truncate">{bot.name}</DialogTitle>
          <DialogDescription>Token usage for this bot. Tokens only — no cost estimates.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="usage" className="flex min-h-0 flex-1 flex-col gap-4">
          <TabsList aria-label="Bot details" className="w-fit shrink-0">
            <TabsTrigger value="usage" className="min-h-11 px-4 sm:min-h-8">Usage</TabsTrigger>
            {extraTabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="min-h-11 px-4 sm:min-h-8">{tab.label}</TabsTrigger>
            ))}
          </TabsList>
          <ScrollArea className="min-h-0 flex-1">
            <TabsContent value="usage"><BotUsagePanel botId={bot.id} /></TabsContent>
            {extraTabs.map((tab) => (
              <TabsContent key={tab.value} value={tab.value}>{tab.content}</TabsContent>
            ))}
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
