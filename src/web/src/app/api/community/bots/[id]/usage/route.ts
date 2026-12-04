import { queries } from "@ameyateams/shared"
import { getDb } from "@/lib/db"
import { withAuth } from "@/lib/middleware/auth-policy"
import { humanAuthPolicy } from "@/lib/middleware/auth"
import { writeError, writeJSON } from "@/lib/middleware/helpers"
import { buildBotUsageReport, parseTimeZone, parseUsageGroup, parseUsagePeriod, periodStart } from "@/lib/community/bot-usage.server"

/** Owner-only per-turn token usage for one bot. Non-owners get 404. */
export const GET = withAuth(humanAuthPolicy, async (req, ctx) => {
  const id = ctx.params?.id as string
  const url = new URL(req.url)
  const period = parseUsagePeriod(url.searchParams.get("period"))
  if (!period) return writeError("period must be today, week or month", 400)
  const group = parseUsageGroup(url.searchParams.get("group"), period)
  if (!group) return writeError("group must be day or hour", 400)
  const timeZone = parseTimeZone(url.searchParams.get("tz"))
  if (!timeZone) return writeError("invalid time zone", 400)

  const db = getDb(ctx.env.DB)
  const bot = await queries.communityBot.getBotOwnedBy(db, id, ctx.userId)
  if (!bot) return writeError("bot not found", 404)

  const since = periodStart(period, new Date(), timeZone)
  const turns = await queries.communityBotUsage.listBotTurnUsageSince(db, id, since.toISOString())
  return writeJSON(buildBotUsageReport(turns, { period, group, since, timeZone }))
})
