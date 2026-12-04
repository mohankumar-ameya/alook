const DAY_MS = 86_400_000

/** "3 Dec 2026, 15:42 IST" in the viewer's time zone. */
export function formatFirstConnected(iso: string, timeZone?: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return iso
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(at)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: "short", ...(timeZone ? { timeZone } : {}) })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value
  const base = `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}`
  return zone ? `${base} ${zone}` : base
}

/** Human uptime: 45s, 23m, 4h 23m, 2d 4h. */
export function formatUptime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

function localDayIndex(at: Date, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", ...(timeZone ? { timeZone } : {}) }).format(at)
  return Math.floor(Date.parse(`${parts}T00:00:00.000Z`) / DAY_MS)
}

/** Calendar days from first connection to today, counting both ends. */
export function daysActive(firstConnectedAt: string, now: Date, timeZone?: string): number {
  const first = new Date(firstConnectedAt)
  if (Number.isNaN(first.getTime())) return 0
  return Math.max(1, localDayIndex(now, timeZone) - localDayIndex(first, timeZone) + 1)
}

/** "Paired 3 Dec" — short pairing date for compact surfaces. */
export function formatPairedShort(iso: string, timeZone?: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ""
  return `Paired ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(timeZone ? { timeZone } : {}) }).format(at)}`
}
