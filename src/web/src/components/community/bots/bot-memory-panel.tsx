"use client"

import type { BotMemoryFilesResponse } from "@ameyateams/shared"
import { useQuery } from "@tanstack/react-query"
import { Check, Copy } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { apiFetch } from "@/lib/api/client"
import { useCanonicalCommunityIdentity, useOptionalCommunityDbRegistry } from "@/lib/community-db/projections"

const MODIFIED_FMT = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })

export const botMemoryFilesKey = (botId: string) => ["community", "bot-memory-files", botId] as const

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, "")} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`
}

/** True only when the signed-in viewer owns this bot. */
export function useBotOwnedByViewer(botId: string): boolean {
  const profile = useCanonicalCommunityIdentity(botId)
  const accountId = useOptionalCommunityDbRegistry()?.accountId
  if (profile?.kind !== "bot") return false
  if (profile.ownedByViewer !== undefined) return profile.ownedByViewer
  return accountId !== undefined && profile.ownerUserId === accountId
}

function CopyPathButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2_000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-11 shrink-0 gap-1.5 sm:h-8"
      onClick={() => {
        void navigator.clipboard?.writeText(path).then(() => setCopied(true), () => setCopied(false))
      }}
    >
      {copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
      {copied ? "Path copied" : "Copy path to clipboard"}
    </Button>
  )
}

export function BotMemoryPanel({ botId }: { botId: string }) {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: botMemoryFilesKey(botId),
    queryFn: ({ signal }) => apiFetch<BotMemoryFilesResponse>(`/api/community/bots/${encodeURIComponent(botId)}/memory-files`, { signal }),
    staleTime: 0,
    retry: false,
  })

  if (isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }
  if (error) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {error.message || "Couldn’t list memory files — retry in a moment."}
        <Button type="button" size="sm" variant="outline" onClick={() => { void refetch() }}>Retry</Button>
      </div>
    )
  }

  const machine = data.machineNickname || data.machineHostname
  return (
    <div data-bot-memory-panel className="flex flex-col gap-4">
      <h3 className="text-sm font-medium">Memory files on {machine}</h3>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        <code data-bot-memory-path className="min-w-0 flex-1 truncate rounded-md bg-surface-muted px-2 py-1 font-mono text-xs" title={data.basePath}>
          {data.basePath}
        </code>
        <CopyPathButton path={data.basePath} />
      </div>
      {data.files.length === 0 ? (
        <p className="text-sm text-muted-foreground">No memory files yet. They appear after the bot saves its first memory.</p>
      ) : (
        <table className="w-full text-left text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Name</th>
              <th className="py-1 text-right font-normal">Size</th>
              <th className="py-1 text-right font-normal">Last modified</th>
            </tr>
          </thead>
          <tbody>
            {data.files.map((file) => (
              <tr key={file.name} className="border-t border-border">
                <td className="max-w-0 truncate py-1 font-mono" title={file.name}>{file.name}</td>
                <td className="py-1 text-right tabular-nums">{formatFileSize(file.sizeBytes)}</td>
                <td className="py-1 text-right text-muted-foreground">{MODIFIED_FMT.format(new Date(file.modifiedAt))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.truncated && <p className="text-xs text-muted-foreground">Showing the first 1,000 files.</p>}
      <p className="text-xs text-muted-foreground">
        These files store the bot’s long-term memory. Open on your machine to view contents.
      </p>
    </div>
  )
}
