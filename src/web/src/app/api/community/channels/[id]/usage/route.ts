import { queries } from "@ameyateams/shared"
import { getDb } from "@/lib/db"
import { withAuth } from "@/lib/middleware/auth-policy"
import { humanAuthPolicy } from "@/lib/middleware/auth"
import { writeError, writeJSON } from "@/lib/middleware/helpers"
import { requireChannelMember } from "@/lib/community/permissions"
import { CHANNEL_FOOTNOTE_WINDOW_DAYS, buildChannelUsageReport, parseTimeZone, startOfZonedDay } from "@/lib/community/bot-usage.server"

const DAY_MS = 86_400_000

/**
 * Bot token usage for one channel: today's aggregate and the recent turns
 * that produced a message (for per-message footnotes). Channel members only.
 */
export const GET = withAuth(humanAuthPolicy, async (req, ctx) => {
  const channelId = ctx.params?.id
  if (!channelId) return writeError("missing channel id", 400)
  const timeZone = parseTimeZone(new URL(req.url).searchParams.get("tz"))
  if (!timeZone) return writeError("invalid time zone", 400)

  const db = getDb(ctx.env.DB)
  const auth = await requireChannelMember(db, channelId, ctx.userId)
  if (!auth.ok) return writeError(auth.error, auth.status)

  const todayStart = startOfZonedDay(new Date(), timeZone)
  const since = new Date(Math.min(todayStart.getTime(), Date.now() - CHANNEL_FOOTNOTE_WINDOW_DAYS * DAY_MS))
  const turns = await queries.communityBotUsage.listChannelTurnUsageSince(db, channelId, since.toISOString())
  return writeJSON(buildChannelUsageReport(turns, { todayStart }))
})
