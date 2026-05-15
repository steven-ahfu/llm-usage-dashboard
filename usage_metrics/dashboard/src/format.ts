export function formatTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function formatCost(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}K`
  return `$${n.toFixed(2)}`
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US")
}

export function shortDate(iso: string): string {
  const d = new Date(iso + "T00:00:00")
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

export function sparkline(values: number[]): string {
  const chars = "▁▂▃▄▅▆▇█"
  if (values.length === 0) return ""
  const max = Math.max(...values)
  if (max === 0) return chars[0]!.repeat(values.length)
  return values
    .map((v) => chars[Math.min(Math.round((v / max) * 7), 7)]!)
    .join("")
}

export function barChart(value: number, max: number, width: number): string {
  if (max === 0) return "░".repeat(width)
  const filled = Math.round((value / max) * width)
  return "█".repeat(Math.min(filled, width)) + "░".repeat(Math.max(width - filled, 0))
}

export function progressBar(ratio: number, width: number): string {
  const filled = Math.round(ratio * width)
  return "━".repeat(Math.min(filled, width)) + "╌".repeat(Math.max(width - filled, 0))
}

export function truncate(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s
  return s.slice(0, maxLen - 1) + "…"
}

export function padRight(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : s + " ".repeat(len - s.length)
}

export function padLeft(s: string, len: number): string {
  return s.length >= len ? s.slice(0, len) : " ".repeat(len - s.length) + s
}
