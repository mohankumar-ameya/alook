import { describe, expect, it } from "vitest";
import { ClaudeEventNormalizer, claudeCallContextTokens } from "./normalizer.js";
import { codexCallContextEvent } from "../codex/telemetry.js";

describe("per-call context usage", () => {
  it("emits the Claude call context size (prompt incl. cache plus reply) with its model", () => {
    const out = new ClaudeEventNormalizer().normalizeLine(JSON.stringify({
      type: "assistant",
      message: {
        model: "claude-opus-4-7",
        usage: { input_tokens: 12, cache_read_input_tokens: 150_000, cache_creation_input_tokens: 2_000, output_tokens: 400 },
        content: [{ type: "text", text: "hi" }],
      },
    }));
    expect(out).toContainEqual({
      kind: "telemetry", name: "context_usage", source: "claude_assistant_usage", tokens: 152_412, model: "claude-opus-4-7",
      call: { input: 12, output: 400, cacheRead: 150_000, cacheWrite: 2_000 },
    });
  });

  it("skips Claude messages without usage", () => {
    expect(claudeCallContextTokens(undefined)).toBeNull();
    expect(claudeCallContextTokens({ output_tokens: 3 })).toBeNull();
  });

  it("uses Codex input (which already includes cache) plus output", () => {
    expect(codexCallContextEvent({ model: "gpt-5-codex", responseId: "r1", usage: { inputTokens: 90_000, cachedInputTokens: 80_000, outputTokens: 1_000 } }))
      .toEqual({
        kind: "telemetry", name: "context_usage", source: "codex_raw_response_completed", tokens: 91_000, model: "gpt-5-codex",
        callId: "r1", call: { input: 10_000, output: 1_000, cacheRead: 80_000, cacheWrite: 0 },
      });
    expect(codexCallContextEvent({ usage: {} })).toBeNull();
  });
});
