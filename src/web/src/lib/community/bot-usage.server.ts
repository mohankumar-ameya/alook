import {
  BOT_USAGE_GROUPS,
  BOT_USAGE_PERIODS,
  type BotTurnUsageSummary,
  type BotUsageGroup,
  type BotUsagePeriod,
  type BotUsageReport,
  type BotUsageTotals,
  type ChannelUsageReport,
} from "@ameyateams/shared"

const DAY_MS = 86_400_000
export const CHANNEL_FOOTNOTE_WINDOW_DAYS = 7

export function parseUsagePeriod(value: string | null): BotUsagePeriod | null {
  if (value === null) return "today"
  return (BOT_USAGE_PERIODS as readonly string[]).includes(value) ? value as BotUsagePeriod : null
}

export function parseUsageGroup(value: string | null, period: BotUsagePeriod): BotUsageGroup | null {
  if (value === null) return period === "today" ? "hour" : "day"
  return (BOT_USAGE_GROUPS as readonly string[]).includes(value) ? value as BotUsageGroup : null
}

export function parseTimeZone(value: string | null): string | null {
  if (value === null) return "UTC"
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0)
    return value
  } catch {
    return null
  }
}

function zonedParts(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at)
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") }
}

/** Start of the viewer's local day containing `at`, as a UTC instant. */
export function startOfZonedDay(at: Date, timeZone: string): Date {
  const parts = zonedParts(at, timeZone)
  const elapsed = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + at.getUTCMilliseconds()
  return new Date(at.getTime() - elapsed)
}

export function periodStart(period: BotUsagePeriod, now: Date, timeZone: string): Date {
  const today = startOfZonedDay(now, timeZone)
  if (period === "today") return today
  return new Date(today.getTime() - (period === "week" ? 6 : 29) * DAY_MS)
}

export function usageBucket(iso: string, group: BotUsageGroup, timeZone: string): string {
  const parts = zonedParts(new Date(iso), timeZone)
  const pad = (value: number) => String(value).padStart(2, "0")
  const day = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
  return group === "day" ? day : `${day}T${pad(parts.hour)}:00`
}

export function emptyTotals(): BotUsageTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheCreation: 0, total: 0, turns: 0 }
}

function addTurn(totals: BotUsageTotals, turn: BotTurnUsageSummary) {
  totals.input += turn.inputTokens
  totals.output += turn.outputTokens
  totals.cacheRead += turn.cacheReadTokens
  totals.cacheCreation += turn.cacheCreationTokens
  totals.total += turn.totalTokens
  totals.turns += 1
}

export function sumTurns(turns: readonly BotTurnUsageSummary[]): BotUsageTotals {
  const totals = emptyTotals()
  for (const turn of turns) addTurn(totals, turn)
  return totals
}

export function buildBotUsageReport(
  turns: readonly BotTurnUsageSummary[],
  input: { period: BotUsagePeriod; group: BotUsageGroup; since: Date; timeZone: string },
): BotUsageReport {
  const byModel = new Map<string | null, BotUsageTotals>()
  const timeline = new Map<string, number>()
  const sessions = new Map<string | null, BotUsageTotals & { firstAt: string; lastAt: string }>()
  for (const turn of turns) {
    const model = byModel.get(turn.model) ?? emptyTotals()
    addTurn(model, turn)
    byModel.set(turn.model, model)

    const bucket = usageBucket(turn.turnStartedAt, input.group, input.timeZone)
    timeline.set(bucket, (timeline.get(bucket) ?? 0) + turn.totalTokens)

    const session = sessions.get(turn.sessionId) ?? { ...emptyTotals(), firstAt: turn.turnStartedAt, lastAt: turn.turnFinishedAt }
    addTurn(session, turn)
    if (turn.turnStartedAt < session.firstAt) session.firstAt = turn.turnStartedAt
    if (turn.turnFinishedAt > session.lastAt) session.lastAt = turn.turnFinishedAt
    sessions.set(turn.sessionId, session)
  }
  return {
    period: input.period,
    group: input.group,
    since: input.since.toISOString(),
    totals: sumTurns(turns),
    byModel: [...byModel.entries()]
      .map(([model, totals]) => ({ model, ...totals }))
      .sort((left, right) => right.total - left.total),
    timeline: [...timeline.entries()]
      .map(([period, tokens]) => ({ period, tokens }))
      .sort((left, right) => left.period.localeCompare(right.period)),
    sessions: [...sessions.entries()]
      .map(([sessionId, totals]) => ({ sessionId, ...totals }))
      .sort((left, right) => right.lastAt.localeCompare(left.lastAt)),
  }
}

export function buildChannelUsageReport(
  turns: readonly BotTurnUsageSummary[],
  input: { todayStart: Date },
): ChannelUsageReport {
  const todayIso = input.todayStart.toISOString()
  return {
    since: todayIso,
    totals: sumTurns(turns.filter((turn) => turn.turnFinishedAt >= todayIso)),
    turns: turns.filter((turn) => turn.lastMessageId !== null),
  }
}
