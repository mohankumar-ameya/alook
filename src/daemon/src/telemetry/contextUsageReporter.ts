import {
  BOT_CONTEXT_ABOUT_TO_COMPACT_PERCENT,
  BOT_CONTEXT_MODEL_MAX,
  contextUsagePercent,
  modelContextLimit,
  type AgentContextUsageMessage,
} from "@ameyateams/shared";

export type ContextUsageUpdate =
  | { kind: "usage"; tokens: number; model?: string }
  | { kind: "compacted" }
  | { kind: "session" };

type Timer = ReturnType<typeof setTimeout>;

type AgentContextEntry = {
  tokens: number;
  model: string | null;
  compactedAt: string | null;
  lastSentAt: number;
  trailing: Timer | null;
};

export const CONTEXT_USAGE_MIN_INTERVAL_MS = 5_000;

/**
 * Tracks each bot's current-session context fill from per-call usage and
 * emits throttled `agent_context_usage` frames: at most one per interval
 * (trailing edge carries the latest count), immediately on compaction or a
 * new session.
 */
export class ContextUsageReporter {
  private readonly agents = new Map<string, AgentContextEntry>();
  private readonly minIntervalMs: number;
  private readonly now: () => number;

  constructor(
    private readonly send: (frame: AgentContextUsageMessage) => void,
    private readonly fallbackModel: (agentId: string) => string | null,
    opts: { minIntervalMs?: number; now?: () => number } = {},
  ) {
    this.minIntervalMs = opts.minIntervalMs ?? CONTEXT_USAGE_MIN_INTERVAL_MS;
    this.now = opts.now ?? Date.now;
  }

  update(agentId: string, update: ContextUsageUpdate): void {
    let entry = this.agents.get(agentId);
    if (!entry) {
      if (update.kind !== "usage") return;
      entry = { tokens: 0, model: null, compactedAt: null, lastSentAt: -Infinity, trailing: null };
      this.agents.set(agentId, entry);
    }
    if (update.kind === "usage") {
      entry.tokens = Math.max(0, Math.round(update.tokens));
      if (update.model) entry.model = update.model.slice(0, BOT_CONTEXT_MODEL_MAX);
      this.schedule(agentId, entry);
      return;
    }
    if (update.kind === "compacted") {
      entry.compactedAt = new Date(this.now()).toISOString();
    } else {
      entry.tokens = 0;
      entry.compactedAt = null;
    }
    this.flush(agentId, entry);
  }

  dispose(): void {
    for (const entry of this.agents.values()) {
      if (entry.trailing) clearTimeout(entry.trailing);
    }
    this.agents.clear();
  }

  private schedule(agentId: string, entry: AgentContextEntry): void {
    if (entry.trailing) return;
    const wait = entry.lastSentAt + this.minIntervalMs - this.now();
    if (wait <= 0) {
      this.flush(agentId, entry);
      return;
    }
    entry.trailing = setTimeout(() => {
      entry.trailing = null;
      if (this.agents.get(agentId) === entry) this.flush(agentId, entry);
    }, wait);
    entry.trailing.unref?.();
  }

  private flush(agentId: string, entry: AgentContextEntry): void {
    if (entry.trailing) {
      clearTimeout(entry.trailing);
      entry.trailing = null;
    }
    entry.lastSentAt = this.now();
    const model = entry.model ?? this.fallbackModel(agentId)?.slice(0, BOT_CONTEXT_MODEL_MAX) ?? null;
    const limit = modelContextLimit(model);
    const percent = contextUsagePercent(entry.tokens, limit);
    this.send({
      type: "agent_context_usage",
      agentId,
      sessionTokens: entry.tokens,
      limit,
      percent,
      aboutToCompact: percent !== null && percent > BOT_CONTEXT_ABOUT_TO_COMPACT_PERCENT,
      model: model || null,
      compactedAt: entry.compactedAt,
    });
  }
}
