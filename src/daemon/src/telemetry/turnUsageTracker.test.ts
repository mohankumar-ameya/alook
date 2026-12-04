import { describe, expect, it } from "vitest";
import type { BotTurnUsageMessage } from "@ameyateams/shared";
import { TurnUsageTracker, channelIdFromSendPath } from "./turnUsageTracker.js";

function tracker() {
  const frames: BotTurnUsageMessage[] = [];
  let clock = Date.parse("2026-12-04T10:00:00.000Z");
  const t = new TurnUsageTracker((frame) => frames.push(frame), (at) => at.toISOString().slice(0, 10), () => new Date(clock));
  return { t, frames, advance: (ms: number) => { clock += ms; } };
}

const call = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({ input, output, cacheRead, cacheWrite });

describe("TurnUsageTracker", () => {
  it("sums distinct calls per turn, replacing repeated snapshots of one call", () => {
    const { t, frames, advance } = tracker();
    t.update("b1", { kind: "turn_started", turnId: "turn_1", sessionId: "s1" });
    t.update("b1", { kind: "call", turnId: "turn_1", callId: "msg_a", model: "claude-opus-4-7", call: call(10, 5, 1_000, 50) });
    t.update("b1", { kind: "call", turnId: "turn_1", callId: "msg_a", call: call(10, 40, 1_000, 50) });
    t.update("b1", { kind: "call", turnId: "turn_1", callId: "msg_b", call: call(3, 200, 1_100, 0) });
    t.recordSend("b1", "/api/community/channels/ch_1/messages");
    advance(30_000);
    t.update("b1", { kind: "turn_completed", turnId: "turn_1" });

    expect(frames).toEqual([{
      type: "bot_turn_usage", agentId: "b1", turnId: "turn_1", sessionId: "s1", model: "claude-opus-4-7",
      inputTokens: 13, outputTokens: 240, cacheReadTokens: 2_100, cacheCreationTokens: 50,
      startedAt: "2026-12-04T10:00:00.000Z", finishedAt: "2026-12-04T10:00:30.000Z", day: "2026-12-04", channelId: "ch_1",
    }]);
  });

  it("skips turns that used no tokens and ignores calls from other turns", () => {
    const { t, frames } = tracker();
    t.update("b1", { kind: "turn_started", turnId: "turn_1", sessionId: null });
    t.update("b1", { kind: "call", turnId: "turn_other", callId: "x", call: call(10, 10) });
    t.update("b1", { kind: "turn_completed", turnId: "turn_1" });
    expect(frames).toHaveLength(0);
  });

  it("extracts the channel only from message send paths", () => {
    expect(channelIdFromSendPath("/api/community/channels/ch%201/messages")).toBe("ch 1");
    expect(channelIdFromSendPath("/api/community/channels/ch_1/messages?x=1")).toBe("ch_1");
    expect(channelIdFromSendPath("/api/community/channels/ch_1/members")).toBeNull();
  });
});
