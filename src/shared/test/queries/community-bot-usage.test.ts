import { describe, expect, it } from "vitest"
import * as q from "../../src/db/queries/community/bot-usage"
import { createMigratedDb } from "../helpers/migrated-db"

function setup() {
  const migrated = createMigratedDb()
  migrated.sqlite.exec(`
    INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt,isBot,ownerUserId,discriminator)
      VALUES ('owner_1','Owner','owner@example.test',1,'2026-01-01','2026-01-01',0,NULL,'9999'),
             ('bot_1','Helper','bot@example.test',1,'2026-01-01','2026-01-01',1,'owner_1','0001');
    INSERT INTO community_machine
      (id,user_id,display_name,hostname,platform,arch,available_runtimes,status,created_at,updated_at)
      VALUES ('machine_1','owner_1','Work Mac','host','darwin','arm64','[]','online','2026-01-01','2026-01-01');
  `)
  return migrated
}

const turn = (over: Partial<Parameters<typeof q.insertBotTurnUsage>[1]> = {}) => ({
  agentId: "bot_1",
  machineId: "machine_1",
  turnId: "turn_1",
  sessionId: "session_1",
  model: "claude-opus-4-7",
  inputTokens: 100,
  outputTokens: 900,
  cacheReadTokens: 1_200,
  cacheCreationTokens: 100,
  startedAt: "2026-12-04T10:00:00.000Z",
  finishedAt: "2026-12-04T10:00:30.000Z",
  channelId: "channel_1",
  lastMessageId: "message_2",
  ...over,
})

describe("bot turn usage queries", () => {
  it("inserts a turn once, ignoring a replay of the same bot turn", async () => {
    const { sqlite, db } = setup()
    try {
      const first = await q.insertBotTurnUsage(db, turn())
      expect(first).toMatchObject({ botId: "bot_1", model: "claude-opus-4-7", totalTokens: 2_300, lastMessageId: "message_2" })
      expect(await q.insertBotTurnUsage(db, turn({ inputTokens: 5 }))).toBeNull()
      expect(await q.listBotTurnUsageSince(db, "bot_1", "2026-12-04T00:00:00.000Z")).toHaveLength(1)
    } finally {
      sqlite.close()
    }
  })

  it("rolls the model and cache split into the daily row without touching snapshot totals", async () => {
    const { sqlite, db } = setup()
    try {
      sqlite.exec(`INSERT INTO community_bot_daily_token_usage (bot_id, day, input_tokens, output_tokens, cache_tokens, updated_at)
        VALUES ('bot_1', '2026-12-04', 10, 20, 30, '2026-12-04T09:00:00.000Z')`)
      const daily = { botId: "bot_1", day: "2026-12-04", cacheReadTokens: 1_000, cacheCreationTokens: 50, now: "2026-12-04T10:00:00.000Z" }
      await q.addTurnToDailyUsage(db, { ...daily, model: "claude-opus-4-7" })
      await q.addTurnToDailyUsage(db, { ...daily, model: null })
      expect(sqlite.prepare(`SELECT input_tokens AS input, model_name AS model, cache_read_tokens AS cacheRead,
        cache_creation_tokens AS cacheCreation FROM community_bot_daily_token_usage WHERE bot_id = 'bot_1'`).get())
        .toEqual({ input: 10, model: "claude-opus-4-7", cacheRead: 2_000, cacheCreation: 100 })
    } finally {
      sqlite.close()
    }
  })

  it("scopes channel and bot reads by id and time, newest first", async () => {
    const { sqlite, db } = setup()
    try {
      await q.insertBotTurnUsage(db, turn({ turnId: "old", startedAt: "2026-12-03T10:00:00.000Z", finishedAt: "2026-12-03T10:00:05.000Z" }))
      await q.insertBotTurnUsage(db, turn({ turnId: "new", startedAt: "2026-12-04T11:00:00.000Z", finishedAt: "2026-12-04T11:00:05.000Z" }))
      await q.insertBotTurnUsage(db, turn({ turnId: "elsewhere", channelId: "channel_2" }))
      const channel = await q.listChannelTurnUsageSince(db, "channel_1", "2026-12-04T00:00:00.000Z")
      expect(channel.map((row) => row.turnStartedAt)).toEqual(["2026-12-04T11:00:00.000Z"])
      expect(await q.latestTurnModels(db, ["bot_1", "bot_missing"])).toEqual(new Map([["bot_1", "claude-opus-4-7"]]))
    } finally {
      sqlite.close()
    }
  })

  it("finds the bot's newest message in the channel within the turn window", async () => {
    const { sqlite, db } = setup()
    try {
      sqlite.pragma("foreign_keys = OFF")
      const insert = sqlite.prepare(`INSERT INTO community_message (id, channel_id, author_id, content, type, seq, created_at)
        VALUES (?, 'channel_1', ?, 'hi', 'chat', ?, ?)`)
      insert.run("message_1", "bot_1", 1, "2026-12-04T10:00:05.000Z")
      insert.run("message_2", "bot_1", 2, "2026-12-04T10:00:20.000Z")
      insert.run("message_3", "owner_1", 3, "2026-12-04T10:00:25.000Z")
      insert.run("message_4", "bot_1", 4, "2026-12-04T10:05:00.000Z")
      expect(await q.findLastBotMessageInTurn(db, {
        channelId: "channel_1", botId: "bot_1", since: "2026-12-04T10:00:00.000Z", until: "2026-12-04T10:00:30.000Z",
      })).toBe("message_2")
    } finally {
      sqlite.close()
    }
  })
})
