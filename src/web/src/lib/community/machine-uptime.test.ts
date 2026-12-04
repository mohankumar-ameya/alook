import { describe, expect, it } from "vitest"
import { daysActive, formatFirstConnected, formatPairedShort, formatUptime } from "./machine-uptime"

describe("machine uptime formatting", () => {
  it("formats first connection in the given time zone with its abbreviation", () => {
    expect(formatFirstConnected("2026-12-03T10:12:00.000Z", "Asia/Kolkata")).toMatch(/^3 Dec 2026, 15:42 (IST|GMT\+5:30)$/)
    expect(formatFirstConnected("2026-12-03T10:12:00.000Z", "UTC")).toMatch(/^3 Dec 2026, 10:12 (UTC|GMT)$/)
  })

  it("formats uptime in s / m / h / d", () => {
    expect([45, 23 * 60, 4 * 3600 + 23 * 60, 2 * 86400 + 4 * 3600].map(formatUptime)).toEqual(["45s", "23m", "4h 23m", "2d 4h"])
  })

  it("counts calendar days active including the first and current day", () => {
    expect(daysActive("2026-12-03T10:12:00.000Z", new Date("2026-12-04T06:00:00.000Z"), "Asia/Kolkata")).toBe(2)
    expect(daysActive("2026-12-04T01:00:00.000Z", new Date("2026-12-04T23:00:00.000Z"), "UTC")).toBe(1)
  })

  it("formats the short paired label", () => {
    expect(formatPairedShort("2026-12-03T10:12:00.000Z", "UTC")).toBe("Paired 3 Dec")
  })
})
