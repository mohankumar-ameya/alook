import { lstat, readdir } from "node:fs/promises";
import path from "node:path";
import {
  MEMORY_LIST_MAX_FILES,
  MEMORY_LIST_NAME_MAX,
  type MemoryFileEntry,
  type MemoryListResult,
} from "@ameyateams/shared";

const BOT_ID_RE = /^[A-Za-z0-9_-]+$/;

/**
 * Lists file metadata under `<baseDir>/<botId>/` — relative name, size and
 * modification time. Never opens a file, never follows symlinks, and stops
 * at `MEMORY_LIST_MAX_FILES` entries (reported as `truncated`).
 */
export async function listMemoryFiles(
  baseDir: string,
  botId: string,
  maxFiles = MEMORY_LIST_MAX_FILES,
): Promise<MemoryListResult> {
  if (!BOT_ID_RE.test(botId)) return { status: "error", code: "invalid_bot", message: "Invalid bot id" };
  const root = path.join(baseDir, botId);
  try {
    const rootStat = await lstat(root);
    if (!rootStat.isDirectory()) return { status: "error", code: "not_found", message: "No memory directory for this bot yet" };
  } catch {
    return { status: "error", code: "not_found", message: "No memory directory for this bot yet" };
  }

  const files: MemoryFileEntry[] = [];
  let truncated = false;
  const pending = [""];
  while (pending.length > 0 && !truncated) {
    const relativeDir = pending.shift()!;
    let entries;
    try {
      entries = await readdir(path.join(root, relativeDir), { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        pending.push(relative);
        continue;
      }
      if (!entry.isFile()) continue;
      if (files.length >= maxFiles) {
        truncated = true;
        break;
      }
      try {
        const stat = await lstat(path.join(root, relative));
        files.push({
          name: relative.slice(0, MEMORY_LIST_NAME_MAX),
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Removed between readdir and lstat; skip it.
      }
    }
  }
  files.sort((left, right) => left.name.localeCompare(right.name));
  return { status: "complete", basePath: root.endsWith(path.sep) ? root : root + path.sep, files, truncated };
}
