import type { ComponentPropsWithoutRef, CSSProperties, MouseEventHandler, ReactNode } from "react"
import { Bot } from "lucide-react"
import { cn } from "@/lib/utils"

type TimestampProps = Omit<ComponentPropsWithoutRef<"time">, "children" | "className"> & {
  [attribute: `data-${string}`]: string | number | boolean | undefined
}

type MessageAuthorLineProps = {
  authorName: string
  timestamp?: ReactNode
  timestampProps?: TimestampProps
  onAuthorClick?: MouseEventHandler<HTMLButtonElement>
  color?: CSSProperties["color"]
  variant?: "message" | "compact" | "note"
  bot?: boolean
  className?: string
}

const typography = {
  message: {
    author: "text-base font-medium leading-[1.4]",
    timestamp: "text-xs text-muted-foreground",
  },
  compact: {
    author: "text-sm font-medium",
    timestamp: "text-xs text-muted-foreground",
  },
  note: {
    author: "font-semibold",
    timestamp: "font-mono text-[9px] tabular-nums text-(--note-muted)",
  },
}

export function MessageAuthorLine({
  authorName,
  timestamp,
  timestampProps,
  onAuthorClick,
  color,
  variant = "message",
  bot = false,
  className,
}: MessageAuthorLineProps) {
  const authorClassName = cn("min-w-0 max-w-full truncate", typography[variant].author)
  return (
    <div
      data-message-author-line
      className={cn(
        "flex min-w-0 max-w-full items-baseline gap-2",
        variant === "note" && "w-fit items-center text-xs leading-4",
        className,
      )}
    >
      {onAuthorClick ? (
        <button
          type="button"
          onClick={onAuthorClick}
          title={authorName}
          className={cn(authorClassName, "hover:underline")}
          style={{ color }}
        >
          {authorName}
        </button>
      ) : (
        <span title={authorName} className={authorClassName} style={{ color }}>
          {authorName}
        </span>
      )}
      {bot && (
        <span
          data-message-bot-badge
          className="inline-flex shrink-0 items-center gap-1 self-center rounded-sm bg-surface-muted px-1.5 py-0.5 text-2xs font-medium uppercase leading-none tracking-wide text-muted-foreground"
        >
          <Bot aria-hidden className="size-3" />
          Bot
        </span>
      )}
      {timestamp != null && (
        <time
          {...timestampProps}
          className={cn("shrink-0 whitespace-nowrap", typography[variant].timestamp)}
          suppressHydrationWarning
        >
          {timestamp}
        </time>
      )}
      {bot && timestamp != null && (
        <span data-message-bot-auto className="shrink-0 whitespace-nowrap text-xs text-text-tertiary">
          · auto
        </span>
      )}
    </div>
  )
}
