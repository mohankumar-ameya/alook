import {
  BOT_BUSY_HEARTBEAT_MS,
  BOT_BUSY_MIN_INTERVAL_MS,
  BOT_BUSY_TARGET_MAX,
  BOT_BUSY_TOOL_MAX,
  type AgentBusyMessage,
  type BotBusyState,
} from "@ameyateams/shared";

export type BotBusyUpdate = { state: BotBusyState; tool?: string; target?: string };

type Timer = ReturnType<typeof setTimeout>;

type AgentBusyEntry = {
  current: BotBusyUpdate;
  seq: number;
  lastSentAt: number;
  sentActive: boolean;
  trailing: Timer | null;
  heartbeat: ReturnType<typeof setInterval> | null;
};

const sameUpdate = (left: BotBusyUpdate, right: BotBusyUpdate) =>
  left.state === right.state && left.tool === right.tool && left.target === right.target;

function normalize(update: BotBusyUpdate): BotBusyUpdate {
  if (update.state !== "tool_call") return { state: update.state };
  const tool = update.tool?.slice(0, BOT_BUSY_TOOL_MAX) || undefined;
  const target = update.target?.slice(0, BOT_BUSY_TARGET_MAX) || undefined;
  return { state: "tool_call", ...(tool ? { tool } : {}), ...(target ? { target } : {}) };
}

/**
 * Coalesces per-bot busy transitions into `agent_busy` frames: at most one
 * frame per `minIntervalMs` (trailing edge keeps the latest state), a
 * heartbeat re-assert while active so late viewers catch up, and an immediate
 * idle frame that tears both timers down.
 */
export class BotBusyReporter {
  private readonly agents = new Map<string, AgentBusyEntry>();
  private readonly minIntervalMs: number;
  private readonly heartbeatMs: number;
  private readonly now: () => number;

  constructor(
    private readonly send: (frame: AgentBusyMessage) => void,
    opts: { minIntervalMs?: number; heartbeatMs?: number; now?: () => number } = {},
  ) {
    this.minIntervalMs = opts.minIntervalMs ?? BOT_BUSY_MIN_INTERVAL_MS;
    this.heartbeatMs = opts.heartbeatMs ?? BOT_BUSY_HEARTBEAT_MS;
    this.now = opts.now ?? Date.now;
  }

  update(agentId: string, raw: BotBusyUpdate): void {
    const update = normalize(raw);
    const entry = this.agents.get(agentId);
    if (!entry) {
      if (update.state === "idle") return;
      this.agents.set(agentId, { current: update, seq: 0, lastSentAt: -Infinity, sentActive: false, trailing: null, heartbeat: null });
      this.flush(agentId);
      return;
    }
    if (sameUpdate(entry.current, update)) return;
    entry.current = update;
    if (update.state === "idle") {
      this.clearTimers(entry);
      if (entry.sentActive) this.emit(agentId, entry);
      this.agents.delete(agentId);
      return;
    }
    if (entry.trailing) return;
    const wait = entry.lastSentAt + this.minIntervalMs - this.now();
    if (wait <= 0) {
      this.flush(agentId);
      return;
    }
    entry.trailing = setTimeout(() => {
      entry.trailing = null;
      if (this.agents.get(agentId) === entry) this.flush(agentId);
    }, wait);
    entry.trailing.unref?.();
  }

  idle(agentId: string): void {
    this.update(agentId, { state: "idle" });
  }

  dispose(): void {
    for (const entry of this.agents.values()) this.clearTimers(entry);
    this.agents.clear();
  }

  private flush(agentId: string): void {
    const entry = this.agents.get(agentId);
    if (!entry) return;
    this.emit(agentId, entry);
    if (!entry.heartbeat) {
      entry.heartbeat = setInterval(() => {
        if (this.agents.get(agentId) === entry && !entry.trailing) this.emit(agentId, entry);
      }, this.heartbeatMs);
      entry.heartbeat.unref?.();
    }
  }

  private emit(agentId: string, entry: AgentBusyEntry): void {
    const now = this.now();
    entry.seq = Math.max(entry.seq + 1, Math.floor(now));
    entry.lastSentAt = now;
    if (entry.current.state !== "idle") entry.sentActive = true;
    this.send({ type: "agent_busy", agentId, seq: entry.seq, ...entry.current });
  }

  private clearTimers(entry: AgentBusyEntry): void {
    if (entry.trailing) clearTimeout(entry.trailing);
    if (entry.heartbeat) clearInterval(entry.heartbeat);
    entry.trailing = null;
    entry.heartbeat = null;
  }
}
