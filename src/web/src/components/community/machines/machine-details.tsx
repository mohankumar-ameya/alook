"use client"

import type { MachineSummary } from "@/hooks/community/use-machines"
import { daysActive, formatFirstConnected, formatUptime } from "@/lib/community/machine-uptime"

export function MachineDetails({ machine, now, id }: {
  machine: Pick<MachineSummary, "firstConnectedAt" | "totalUptimeSeconds">
  now: number
  id: string
}) {
  const days = machine.firstConnectedAt ? daysActive(machine.firstConnectedAt, new Date(now)) : null
  return (
    <dl id={id} data-machine-details className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-3 text-xs">
      <dt className="text-muted-foreground">First connected</dt>
      <dd data-machine-first-connected>{machine.firstConnectedAt ? formatFirstConnected(machine.firstConnectedAt) : "Unknown"}</dd>
      <dt className="text-muted-foreground">Total uptime</dt>
      <dd data-machine-uptime className="tabular-nums">{formatUptime(machine.totalUptimeSeconds ?? 0)}</dd>
      <dt className="text-muted-foreground">Days active</dt>
      <dd data-machine-days-active className="tabular-nums">{days === null ? "Unknown" : `${days} ${days === 1 ? "day" : "days"}`}</dd>
    </dl>
  )
}
