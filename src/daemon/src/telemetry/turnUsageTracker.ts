import { BOT_TURN_USAGE_MODEL_MAX, type BotTurnUsageMessage } from "@ameyateams/shared";

export type TurnCallUsage = { input: number; output: number; cacheRead: number; cacheWrite: number };

export type TurnUsageUpdate =
  | { kind: "turn_started"; turnId: string; sessionId: string | null }
  | { kind: "call"; turnId?: string; callId?: string; model?: string; call: TurnCallUsage }
  | { kind: "turn_completed"; turnId: string };

type OpenTurn = {
  turnId: string;
  sessionId: string | null;
  startedAt: Date;
  calls: Map<string, TurnCallUsage>;
  anonymousCalls: number;
  model: string | null;
  channelId: string | null;
};

const SEND_PATH_RE = /^\/api\/community\/channels\/([^/?]+)\/messages(?:[/?]|$)/;

export function channelIdFromSendPath(pathname: string): string | null {
  const match = SEND_PATH_RE.exec(pathname);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/**
 * Sums per-call usage into one record per turn. Repeated snapshots of the
 * same provider call (same call id) replace rather than add. The channel of
 * the turn's last send lets the server link the record to that bot message.
 */
export class TurnUsageTracker {
  private readonly turns = new Map<string, OpenTurn>();

  constructor(
    private readonly send: (frame: BotTurnUsageMessage) => void,
    private readonly dayFor: (at: Date) => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  update(agentId: string, update: TurnUsageUpdate): void {
    if (update.kind === "turn_started") {
      this.turns.set(agentId, {
        turnId: update.turnId,
        sessionId: update.sessionId,
        startedAt: this.now(),
        calls: new Map(),
        anonymousCalls: 0,
        model: null,
        channelId: null,
      });
      return;
    }
    const turn = this.turns.get(agentId);
    if (!turn) return;
    if (update.kind === "call") {
      if (update.turnId && update.turnId !== turn.turnId) return;
      const key = update.callId ?? `anonymous:${turn.anonymousCalls++}`;
      turn.calls.set(key, update.call);
      if (update.model) turn.model = update.model.slice(0, BOT_TURN_USAGE_MODEL_MAX);
      return;
    }
    if (update.turnId !== turn.turnId) return;
    this.turns.delete(agentId);
    this.finish(agentId, turn);
  }

  recordSend(agentId: string, pathname: string): void {
    const turn = this.turns.get(agentId);
    const channelId = channelIdFromSendPath(pathname);
    if (turn && channelId) turn.channelId = channelId;
  }

  forget(agentId: string): void {
    this.turns.delete(agentId);
  }

  private finish(agentId: string, turn: OpenTurn): void {
    const totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    for (const call of turn.calls.values()) {
      totals.input += call.input;
      totals.output += call.output;
      totals.cacheRead += call.cacheRead;
      totals.cacheWrite += call.cacheWrite;
    }
    if (totals.input + totals.output + totals.cacheRead + totals.cacheWrite === 0) return;
    const finishedAt = this.now();
    this.send({
      type: "bot_turn_usage",
      agentId,
      turnId: turn.turnId.slice(0, 128),
      sessionId: turn.sessionId ? turn.sessionId.slice(0, 256) : null,
      model: turn.model,
      inputTokens: totals.input,
      outputTokens: totals.output,
      cacheReadTokens: totals.cacheRead,
      cacheCreationTokens: totals.cacheWrite,
      startedAt: turn.startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      day: this.dayFor(finishedAt),
      channelId: turn.channelId,
    });
  }
}
