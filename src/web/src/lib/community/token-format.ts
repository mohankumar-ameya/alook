const trimDecimal = (value: number) => value.toFixed(1).replace(/\.0$/, "")

/** Compact token count: 950, 2.3k, 12.4k, 178k, 1.2M. */
export function formatTokenCount(tokens: number): string {
  const value = Math.max(0, Math.round(tokens))
  if (value < 1_000) return String(value)
  if (value < 100_000) return `${trimDecimal(value / 1_000)}k`
  if (value < 1_000_000) return `${Math.round(value / 1_000)}k`
  return `${trimDecimal(value / 1_000_000)}M`
}

/** Exact count with grouping separators: 178,234. */
export function formatTokenCountExact(tokens: number): string {
  return Math.max(0, Math.round(tokens)).toLocaleString("en-US")
}
