import { describe, expect, it } from "vitest";
import { botBusyForEvent } from "./managerRuntime.js";

describe("botBusyForEvent", () => {
  it("maps turn lifecycle events to thinking and idle", () => {
    expect(botBusyForEvent({ type: "turn_started" })).toEqual({ state: "thinking" });
    expect(botBusyForEvent({ type: "tool_finished" })).toEqual({ state: "thinking" });
    expect(botBusyForEvent({ type: "turn_completed" })).toEqual({ state: "idle" });
    expect(botBusyForEvent({ type: "token_usage" })).toBeNull();
  });

  it("reports a tool call with its audited target", () => {
    expect(botBusyForEvent({ type: "tool_started", name: "Read", input: { file_path: "src/schema.ts" } }))
      .toEqual({ state: "tool_call", tool: "read", target: "src/schema.ts" });
  });

  it("treats the bot posting through the CLI as writing, without exposing the command", () => {
    expect(botBusyForEvent({ type: "tool_started", name: "Bash", input: { command: "alook message send --remind-after 10m --channel c1" } }))
      .toEqual({ state: "writing" });
  });

  it("shows other internal CLI calls as thinking rather than writing", () => {
    expect(botBusyForEvent({ type: "tool_started", name: "Bash", input: { command: "alook inbox pull" } }))
      .toEqual({ state: "thinking" });
  });
});
