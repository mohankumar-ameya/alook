"use client"

import type { BotUsagePeriod, BotUsageReport } from "@ameyateams/shared"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { botUsageQueryOptions } from "@/lib/community/bot-usage"
import { formatModelShortLabel } from "@/lib/community/model-label"
import { formatTokenCount, formatTokenCountExact } from "@/lib/community/token-format"
import { UsageModelBreakdown, UsageTimelineBars } from "./bot-token-usage-chart"

const PERIODS: Array<{ value: BotUsagePeriod; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "month", label: "30 days" },
]

const TIME_FMT = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })

function shortSession(sessionId: string | null) {
  if (!sessionId) return "Unknown session"
  return sessionId.length > 10 ? `…${sessionId.slice(-8)}` : sessionId
}

function UsageTotals({ report }: { report: BotUsageReport }) {
  const parts = [
    { label: "Input", value: report.totals.input },
    { label: "Output", value: report.totals.output },
    { label: "Cache read", value: report.totals.cacheRead },
    { label: "Cache write", value: report.totals.cacheCreation },
  ]
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <span data-bot-usage-total className="font-heading text-2xl font-semibold tabular-nums" title={`${formatTokenCountExact(report.totals.total)} tokens`}>
          {formatTokenCount(report.totals.total)}
        </span>
        <span className="text-sm text-muted-foreground">tokens · {report.totals.turns} {report.totals.turns === 1 ? "turn" : "turns"}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
        {parts.map((part) => (
          <div key={part.label} className="flex flex-col">
            <dt className="text-muted-foreground">{part.label}</dt>
            <dd className="font-mono tabular-nums">{formatTokenCountExact(part.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function SessionTable({ report }: { report: BotUsageReport }) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="py-1 font-normal">Session</th>
          <th className="py-1 text-right font-normal">Turns</th>
          <th className="py-1 text-right font-normal">Tokens</th>
          <th className="hidden py-1 text-right font-normal sm:table-cell">Last active</th>
        </tr>
      </thead>
      <tbody>
        {report.sessions.map((session) => (
          <tr key={session.sessionId ?? "unknown"} className="border-t border-border">
            <td className="py-1 font-mono" title={session.sessionId ?? undefined}>{shortSession(session.sessionId)}</td>
            <td className="py-1 text-right tabular-nums">{session.turns}</td>
            <td className="py-1 text-right font-mono tabular-nums" title={formatTokenCountExact(session.total)}>{formatTokenCount(session.total)}</td>
            <td className="hidden py-1 text-right text-muted-foreground sm:table-cell">{TIME_FMT.format(new Date(session.lastAt))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function BotUsagePanel({ botId }: { botId: string }) {
  const [period, setPeriod] = useState<BotUsagePeriod>("today")
  const { data: report, isPending, isError, refetch } = useQuery(botUsageQueryOptions(botId, period))

  return (
    <div data-bot-usage-panel className="flex flex-col gap-4">
      <div role="group" aria-label="Usage period" className="flex gap-1">
        {PERIODS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={option.value === period ? "secondary" : "ghost"}
            aria-pressed={option.value === period}
            className="h-11 px-3 sm:h-8"
            onClick={() => setPeriod(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {isPending ? (
        <div className="flex flex-col gap-4" aria-busy>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          Couldn’t load usage — retry in a moment.
          <Button type="button" size="sm" variant="outline" onClick={() => { void refetch() }}>Retry</Button>
        </div>
      ) : report.totals.turns === 0 ? (
        <p className="text-sm text-muted-foreground">
          No turns recorded for this period. Usage appears after the bot finishes its next reply.
        </p>
      ) : (
        <>
          <UsageTotals report={report} />
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">By model</h3>
            <UsageModelBreakdown
              rows={report.byModel.map((row) => ({ label: formatModelShortLabel(row.model) ?? "Unknown model", title: row.model ?? undefined, tokens: row.total }))}
            />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">Timeline</h3>
            <UsageTimelineBars points={report.timeline} group={report.group} />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">Sessions</h3>
            <SessionTable report={report} />
          </section>
        </>
      )}
    </div>
  )
}
