import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentBusyMessage } from "@ameyateams/shared";
import { BotBusyReporter } from "./botBusyReporter.js";

describe("BotBusyReporter", () => {
  let frames: AgentBusyMessage[];
  let reporter: BotBusyReporter;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    frames = [];
    reporter = new BotBusyReporter((frame) => frames.push(frame), { minIntervalMs: 300, heartbeatMs: 5_000 });
  });
  afterEach(() => {
    reporter.dispose();
    vi.useRealTimers();
  });

  it("sends the first active state immediately and coalesces rapid changes to the latest", () => {
    reporter.update("b1", { state: "thinking" });
    reporter.update("b1", { state: "tool_call", tool: "Read", target: "a.ts" });
    reporter.update("b1", { state: "tool_call", tool: "Read", target: "b.ts" });
    expect(frames.map((f) => f.state)).toEqual(["thinking"]);
    vi.advanceTimersByTime(300);
    expect(frames).toHaveLength(2);
    expect(frames[1]).toMatchObject({ state: "tool_call", tool: "Read", target: "b.ts" });
    expect(frames[1]!.seq).toBeGreaterThan(frames[0]!.seq);
  });

  it("re-asserts the current state on the heartbeat and stops after idle", () => {
    reporter.update("b1", { state: "writing" });
    vi.advanceTimersByTime(5_000);
    expect(frames.map((f) => f.state)).toEqual(["writing", "writing"]);
    reporter.idle("b1");
    expect(frames.at(-1)).toMatchObject({ state: "idle" });
    expect(frames.at(-1)).not.toHaveProperty("tool");
    vi.advanceTimersByTime(20_000);
    expect(frames).toHaveLength(3);
  });

  it("never sends idle for a bot that was never reported busy, and drops detail outside tool calls", () => {
    reporter.idle("b1");
    expect(frames).toHaveLength(0);
    reporter.update("b1", { state: "thinking", tool: "Read", target: "secret.ts" });
    expect(frames[0]).toEqual({ type: "agent_busy", agentId: "b1", seq: frames[0]!.seq, state: "thinking" });
  });

  it("truncates oversized tool names and targets to the wire limits", () => {
    reporter.update("b1", { state: "tool_call", tool: "T".repeat(100), target: "x".repeat(400) });
    expect(frames[0]!.tool).toHaveLength(64);
    expect(frames[0]!.target).toHaveLength(256);
  });
});
