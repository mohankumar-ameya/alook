import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listMemoryFiles } from "./memoryFiles.js";

describe("listMemoryFiles", () => {
  let base: string;

  beforeEach(async () => {
    base = await mkdtemp(path.join(tmpdir(), "memory-list-"));
    const bot = path.join(base, "bot_1");
    await mkdir(path.join(bot, ".context_timeline"), { recursive: true });
    await writeFile(path.join(bot, "memory.md"), "secret memory contents");
    await writeFile(path.join(bot, ".commits.jsonl"), "{}\n");
    await writeFile(path.join(bot, ".context_timeline", "2026-12-04.jsonl"), "x".repeat(42));
  });
  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("returns relative names, sizes and modification times without contents", async () => {
    const result = await listMemoryFiles(base, "bot_1");
    expect(result.status).toBe("complete");
    if (result.status !== "complete") return;
    expect(result.basePath).toBe(path.join(base, "bot_1") + path.sep);
    expect(result.files.map((file) => file.name)).toEqual([".commits.jsonl", ".context_timeline/2026-12-04.jsonl", "memory.md"]);
    expect(result.files.find((file) => file.name === ".context_timeline/2026-12-04.jsonl")?.sizeBytes).toBe(42);
    expect(JSON.stringify(result)).not.toContain("secret memory contents");
    expect(result.truncated).toBe(false);
  });

  it("caps the listing and reports truncation", async () => {
    const result = await listMemoryFiles(base, "bot_1", 2);
    expect(result.status === "complete" && result.files.length).toBe(2);
    expect(result.status === "complete" && result.truncated).toBe(true);
  });

  it("rejects path-like bot ids, lists a missing directory as empty and skips symlinks", async () => {
    expect(await listMemoryFiles(base, "../etc")).toMatchObject({ status: "error", code: "invalid_bot" });
    expect(await listMemoryFiles(base, "bot_missing")).toEqual({ status: "complete", basePath: path.join(base, "bot_missing") + path.sep, files: [], truncated: false });
    await symlink("/etc/hosts", path.join(base, "bot_1", "linked"));
    const result = await listMemoryFiles(base, "bot_1");
    expect(result.status === "complete" && result.files.some((file) => file.name === "linked")).toBe(false);
  });
});
