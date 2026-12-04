import { describe, expect, it } from "vitest"
import { periodStart, startOfZonedDay, usageBucket } from "./bot-usage.server"

describe("usage periods in the viewer time zone", () => {
  const now = new Date("2026-12-04T20:00:00.000Z")

  it("starts today at local midnight", () => {
    expect(startOfZonedDay(now, "UTC").toISOString()).toBe("2026-12-04T00:00:00.000Z")
    expect(startOfZonedDay(now, "Asia/Kolkata").toISOString()).toBe("2026-12-04T18:30:00.000Z")
  })

  it("covers 7 and 30 local days for week and month", () => {
    expect(periodStart("week", now, "UTC").toISOString()).toBe("2026-11-28T00:00:00.000Z")
    expect(periodStart("month", now, "UTC").toISOString()).toBe("2026-11-05T00:00:00.000Z")
  })

  it("buckets by local day or hour", () => {
    expect(usageBucket("2026-12-04T20:10:00.000Z", "day", "Asia/Kolkata")).toBe("2026-12-05")
    expect(usageBucket("2026-12-04T20:10:00.000Z", "hour", "UTC")).toBe("2026-12-04T20:00")
  })
})
