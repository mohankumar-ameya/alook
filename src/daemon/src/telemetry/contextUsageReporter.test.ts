import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentContextUsageMessage } from "@ameyateams/shared";
import { ContextUsageReporter } from "./contextUsageReporter.js";

describe("ContextUsageReporter", () => {
  let frames: AgentContextUsageMessage[];
  let reporter: ContextUsageReporter;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T10:00:00.000Z"));
    frames = [];
    reporter = new ContextUsageReporter((frame) => frames.push(frame), () => "claude-opus-4-7", { minIntervalMs: 5_000 });
  });
  afterEach(() => {
    reporter.dispose();
    vi.useRealTimers();
  });

  it("reports percent against the model limit and flags about-to-compact above 85%", () => {
    reporter.update("b1", { kind: "usage", tokens: 178_234 });
    expect(frames[0]).toEqual({
      type: "agent_context_usage", agentId: "b1", sessionTokens: 178_234, limit: 200_000, percent: 89,
      aboutToCompact: true, model: "claude-opus-4-7", compactedAt: null,
    });
  });

  it("throttles to the latest count per interval", () => {
    reporter.update("b1", { kind: "usage", tokens: 10_000 });
    reporter.update("b1", { kind: "usage", tokens: 20_000 });
    reporter.update("b1", { kind: "usage", tokens: 30_000 });
    expect(frames).toHaveLength(1);
    vi.advanceTimersByTime(5_000);
    expect(frames.map((frame) => frame.sessionTokens)).toEqual([10_000, 30_000]);
  });

  it("sends compaction and new sessions immediately", () => {
    reporter.update("b1", { kind: "usage", tokens: 190_000 });
    reporter.update("b1", { kind: "compacted" });
    expect(frames.at(-1)).toMatchObject({ compactedAt: "2026-12-04T10:00:00.000Z", sessionTokens: 190_000 });
    reporter.update("b1", { kind: "session" });
    expect(frames.at(-1)).toMatchObject({ sessionTokens: 0, percent: 0, compactedAt: null });
  });

  it("prefers the observed model and reports no limit for unknown models", () => {
    reporter.update("b1", { kind: "usage", tokens: 5_000, model: "mystery-model" });
    expect(frames[0]).toMatchObject({ model: "mystery-model", limit: null, percent: null, aboutToCompact: false });
  });

  it("ignores compaction for a bot that never reported usage", () => {
    reporter.update("b1", { kind: "compacted" });
    expect(frames).toHaveLength(0);
  });
});
