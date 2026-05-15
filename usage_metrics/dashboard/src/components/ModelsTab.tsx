import React from "react"
import { theme } from "../theme"
import type { DashboardData, ModelInfo } from "../data"
import { formatTokens, formatCost, padRight, padLeft, truncate } from "../format"

export function ModelsTab({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  const allModels: (ModelInfo & { provider: string; providerName: string })[] = []
  for (const p of data.providers) {
    for (const m of p.models) {
      allModels.push({ ...m, provider: p.provider, providerName: p.displayName })
    }
  }
  allModels.sort((a, b) => b.costUSD - a.costUSD)

  const maxCost = Math.max(...allModels.map((m) => m.costUSD), 1)
  const barW = Math.max(width - 75, 10)
  const nameW = 30
  const colHeader = [
    padRight("Model", nameW),
    padLeft("Tokens", 12),
    padLeft("In", 10),
    padLeft("Out", 10),
    padLeft("Cost", 10),
  ].join("")
  const sep = "─".repeat(Math.min(width - 4, colHeader.length + barW + 4))

  return (
    <box flexDirection="column" width={width} height={height} gap={1}>
      <text fg={theme.fg.emphasis}><strong>{"  ALL MODELS — COST RANKED"}</strong></text>
      <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
        flexDirection="column" width={width} paddingX={1}>
        <text fg={theme.accent.primary}>{colHeader}</text>
        <text fg={theme.border.default}>{sep}</text>
        {allModels.map((m, i) => {
          const color = (theme.provider as Record<string, string>)[m.provider] || theme.fg.default
          const filled = Math.round((m.costUSD / maxCost) * barW)
          const bar = "█".repeat(filled) + "░".repeat(barW - filled)
          const row = [
            padRight(truncate(m.model, nameW), nameW),
            padLeft(formatTokens(m.totalTokens), 12),
            padLeft(m.inputTokens ? formatTokens(m.inputTokens) : "—", 10),
            padLeft(m.outputTokens ? formatTokens(m.outputTokens) : "—", 10),
            padLeft(formatCost(m.costUSD), 10),
          ].join("")
          return (
            <box key={`${m.model}-${i}`} flexDirection="row">
              <text>
                <span fg={color}>{row}</span>
                {"  "}
                <span fg={color}>{bar}</span>
              </text>
            </box>
          )
        })}
      </box>
      <CacheStats data={data} width={width} />
    </box>
  )
}

function CacheStats({ data, width }: { data: DashboardData; width: number }) {
  const claude = data.providers.find((p) => p.provider === "claude")
  if (!claude) return null
  const cacheModels = claude.models.filter((m) => (m.cacheReadTokens || 0) > 0)
  if (cacheModels.length === 0) return null

  return (
    <box flexDirection="column" width={width}>
      <text fg={theme.fg.emphasis}><strong>{"  CLAUDE CACHE EFFICIENCY"}</strong></text>
      <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
        flexDirection="column" width={width} paddingX={1}>
        {cacheModels.map((m) => {
          const totalIn = (m.inputTokens || 0) + (m.cacheReadTokens || 0) + (m.cacheWriteTokens || 0)
          const cacheHitRate = totalIn > 0 ? ((m.cacheReadTokens || 0) / totalIn) * 100 : 0
          const barW = 30
          const filled = Math.round((cacheHitRate / 100) * barW)
          const bar = "━".repeat(filled) + "╌".repeat(barW - filled)
          return (
            <box key={m.model} flexDirection="row" gap={2}>
              <text width={30}><span fg={theme.provider.claude}>{truncate(m.model, 30)}</span></text>
              <text>
                <span fg={theme.accent.tertiary}>{bar}</span>
                {"  "}
                <span fg={theme.fg.emphasis}>{cacheHitRate.toFixed(1)}{"% hit"}</span>
                {"  "}
                <span fg={theme.fg.muted}>
                  {"(R:"}{formatTokens(m.cacheReadTokens || 0)}
                  {" W:"}{formatTokens(m.cacheWriteTokens || 0)}{")"}
                </span>
              </text>
            </box>
          )
        })}
      </box>
    </box>
  )
}
