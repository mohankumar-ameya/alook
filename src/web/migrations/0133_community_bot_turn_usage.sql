ALTER TABLE community_bot_daily_token_usage ADD COLUMN model_name TEXT;
ALTER TABLE community_bot_daily_token_usage ADD COLUMN cache_read_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE community_bot_daily_token_usage ADD COLUMN cache_creation_tokens INTEGER NOT NULL DEFAULT 0;

CREATE TABLE community_bot_turn_usage (
  id TEXT PRIMARY KEY NOT NULL,
  bot_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  machine_id TEXT NOT NULL REFERENCES community_machine(id) ON DELETE CASCADE,
  session_id TEXT,
  turn_id TEXT NOT NULL,
  model_name TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cache_read_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cache_read_tokens >= 0),
  cache_creation_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cache_creation_tokens >= 0),
  last_message_id TEXT,
  channel_id TEXT,
  turn_started_at TEXT NOT NULL,
  turn_finished_at TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_community_bot_turn_usage_bot_turn
  ON community_bot_turn_usage(bot_id, turn_id);

CREATE INDEX idx_community_bot_turn_usage_bot_started
  ON community_bot_turn_usage(bot_id, turn_started_at);

CREATE INDEX idx_community_bot_turn_usage_machine_started
  ON community_bot_turn_usage(machine_id, turn_started_at);

CREATE INDEX idx_community_bot_turn_usage_channel_finished
  ON community_bot_turn_usage(channel_id, turn_finished_at)
  WHERE channel_id IS NOT NULL;
