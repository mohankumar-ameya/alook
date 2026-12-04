ALTER TABLE community_machine ADD COLUMN first_connected_at TEXT;
ALTER TABLE community_machine ADD COLUMN total_uptime_seconds INTEGER NOT NULL DEFAULT 0;

-- One-time backfill: machines paired before this column existed use their
-- pairing time. community_machine holds one row per paired machine.
UPDATE community_machine SET first_connected_at = created_at WHERE first_connected_at IS NULL;
