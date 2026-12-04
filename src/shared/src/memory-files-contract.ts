import { z } from "zod"

/**
 * Owner-only memory file listing: names, sizes and modification times of the
 * files under a bot's daemon working directory. File contents are never part
 * of this contract.
 */
export const MEMORY_LIST_CAPABILITY = "memory-list-v1"
export const MEMORY_LIST_MAX_FILES = 1000
export const MEMORY_LIST_NAME_MAX = 1024
export const MEMORY_LIST_PATH_MAX = 4096

const requestId = z.string().min(1).max(128)
const botId = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/)

export const MemoryListRequestSchema = z.object({ requestId, botId })
export type MemoryListRequest = z.infer<typeof MemoryListRequestSchema>

export const MemoryListCommandSchema = MemoryListRequestSchema.extend({ type: z.literal("memory:list") })
export type MemoryListCommand = z.infer<typeof MemoryListCommandSchema>

export const MemoryFileEntrySchema = z.strictObject({
  name: z.string().min(1).max(MEMORY_LIST_NAME_MAX),
  sizeBytes: z.number().int().nonnegative(),
  modifiedAt: z.string().datetime(),
})
export type MemoryFileEntry = z.infer<typeof MemoryFileEntrySchema>

export const MemoryListResultSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("complete"),
    basePath: z.string().min(1).max(MEMORY_LIST_PATH_MAX),
    files: z.array(MemoryFileEntrySchema).max(MEMORY_LIST_MAX_FILES),
    truncated: z.boolean(),
  }),
  z.strictObject({
    status: z.literal("error"),
    code: z.string().min(1).max(64),
    message: z.string().min(1).max(512),
  }),
])
export type MemoryListResult = z.infer<typeof MemoryListResultSchema>

export const HostMemoryListFrameSchema = z.strictObject({
  type: z.literal("memory_list"),
  requestId,
  botId,
  result: MemoryListResultSchema,
})
export type HostMemoryListFrame = z.infer<typeof HostMemoryListFrameSchema>

export type BotMemoryFilesResponse = {
  machineNickname: string | null
  machineHostname: string
  basePath: string
  files: MemoryFileEntry[]
  truncated: boolean
}
