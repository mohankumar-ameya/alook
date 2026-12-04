/**
 * Per-turn bot token usage. Every read is scoped by bot, channel or message
 * ids plus an indexed time range (`idx_community_bot_turn_usage_*`); the
 * last-message lookup walks `idx_message_channel_created` inside one turn's
 * window.
 */
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { Database } from "../../index";
import { communityBotDailyTokenUsage, communityBotTurnUsage, communityMessage } from "../../community-schema";
import { turnUsageTotal, type BotTurnUsageMessage, type BotTurnUsageSummary } from "../../../bot-turn-usage";

export const CHANNEL_TURN_USAGE_LIMIT = 500;
export const BOT_TURN_USAGE_READ_LIMIT = 10_000;

type TurnRow = typeof communityBotTurnUsage.$inferSelect;

export function toTurnUsageSummary(row: TurnRow): BotTurnUsageSummary {
  const summary = {
    id: row.id,
    botId: row.botId,
    model: row.modelName ?? null,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    cacheReadTokens: row.cacheReadTokens,
    cacheCreationTokens: row.cacheCreationTokens,
    lastMessageId: row.lastMessageId ?? null,
    channelId: row.channelId ?? null,
    sessionId: row.sessionId ?? null,
    turnStartedAt: row.turnStartedAt,
    turnFinishedAt: row.turnFinishedAt,
  };
  return { ...summary, totalTokens: turnUsageTotal(summary) };
}

/** The bot's newest message in one channel inside a turn's time window. */
export async function findLastBotMessageInTurn(
  db: Database,
  input: { channelId: string; botId: string; since: string; until: string },
): Promise<string | null> {
  const rows = await db
    .select({ id: communityMessage.id })
    .from(communityMessage)
    .where(and(
      eq(communityMessage.channelId, input.channelId),
      gte(communityMessage.createdAt, input.since),
      lte(communityMessage.createdAt, input.until),
      eq(communityMessage.authorId, input.botId),
    ))
    .orderBy(desc(communityMessage.createdAt))
    .limit(1);
  return rows[0]?.id ?? null;
}

/** Insert one turn row; a replayed turn (same bot + turn id) is ignored and returns null. */
export async function insertBotTurnUsage(
  db: Database,
  input: Omit<BotTurnUsageMessage, "type" | "day"> & { machineId: string; lastMessageId: string | null },
): Promise<BotTurnUsageSummary | null> {
  const rows = await db
    .insert(communityBotTurnUsage)
    .values({
      id: "btu_" + nanoid(),
      botId: input.agentId,
      machineId: input.machineId,
      sessionId: input.sessionId,
      turnId: input.turnId,
      modelName: input.model,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      cacheReadTokens: input.cacheReadTokens,
      cacheCreationTokens: input.cacheCreationTokens,
      lastMessageId: input.lastMessageId,
      channelId: input.channelId,
      turnStartedAt: input.startedAt,
      turnFinishedAt: input.finishedAt,
    })
    .onConflictDoNothing({ target: [communityBotTurnUsage.botId, communityBotTurnUsage.turnId] })
    .returning();
  return rows[0] ? toTurnUsageSummary(rows[0]) : null;
}

/**
 * Roll a turn's model and cache split into the daily row. The daemon's daily
 * snapshot upsert owns input/output/cache totals; this only touches the
 * columns it adds.
 */
export async function addTurnToDailyUsage(
  db: Database,
  input: { botId: string; day: string; model: string | null; cacheReadTokens: number; cacheCreationTokens: number; now: string },
): Promise<void> {
  await db
    .insert(communityBotDailyTokenUsage)
    .values({
      botId: input.botId,
      day: input.day,
      modelName: input.model,
      cacheReadTokens: input.cacheReadTokens,
      cacheCreationTokens: input.cacheCreationTokens,
      updatedAt: input.now,
    })
    .onConflictDoUpdate({
      target: [communityBotDailyTokenUsage.botId, communityBotDailyTokenUsage.day],
      set: {
        modelName: sql`coalesce(excluded.model_name, ${communityBotDailyTokenUsage.modelName})`,
        cacheReadTokens: sql`${communityBotDailyTokenUsage.cacheReadTokens} + excluded.cache_read_tokens`,
        cacheCreationTokens: sql`${communityBotDailyTokenUsage.cacheCreationTokens} + excluded.cache_creation_tokens`,
        updatedAt: input.now,
      },
    });
}

export async function listBotTurnUsageSince(db: Database, botId: string, since: string): Promise<BotTurnUsageSummary[]> {
  const rows = await db
    .select()
    .from(communityBotTurnUsage)
    .where(and(eq(communityBotTurnUsage.botId, botId), gte(communityBotTurnUsage.turnStartedAt, since)))
    .orderBy(desc(communityBotTurnUsage.turnStartedAt))
    .limit(BOT_TURN_USAGE_READ_LIMIT);
  return rows.map(toTurnUsageSummary);
}

export async function listChannelTurnUsageSince(db: Database, channelId: string, since: string): Promise<BotTurnUsageSummary[]> {
  const rows = await db
    .select()
    .from(communityBotTurnUsage)
    .where(and(eq(communityBotTurnUsage.channelId, channelId), gte(communityBotTurnUsage.turnFinishedAt, since)))
    .orderBy(desc(communityBotTurnUsage.turnFinishedAt))
    .limit(CHANNEL_TURN_USAGE_LIMIT);
  return rows.map(toTurnUsageSummary);
}

/** Latest observed model per bot, from each bot's newest turn. */
export async function latestTurnModels(db: Database, botIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const botId of botIds) {
    const rows = await db
      .select({ model: communityBotTurnUsage.modelName })
      .from(communityBotTurnUsage)
      .where(eq(communityBotTurnUsage.botId, botId))
      .orderBy(desc(communityBotTurnUsage.turnStartedAt))
      .limit(1);
    if (rows[0]?.model) out.set(botId, rows[0].model);
  }
  return out;
}
