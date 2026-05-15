import React from "react"
import { theme } from "../theme"
import type { DashboardData, ProviderData } from "../data"
import { formatTokens, formatCost, padRight, padLeft } from "../format"

export function ProvidersTab({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  return (
    <box flexDirection="column" width={width} height={height} gap={1}>
      <text fg={theme.fg.emphasis}><strong>{"  PROVIDER COMPARISON"}</strong></text>
      <ComparisonTable providers={data.providers} subscriptions={data.subscriptions} width={width} />
      <box height={1} />
      <text fg={theme.fg.emphasis}><strong>{"  TOKEN DISTRIBUTION"}</strong></text>
      <TokenDistribution providers={data.providers} width={width} />
      <box height={1} />
      <text fg={theme.fg.emphasis}><strong>{"  COST DISTRIBUTION"}</strong></text>
      <CostDistribution providers={data.providers} subscriptions={data.subscriptions} width={width} />
    </box>
  )
}

function ComparisonTable({
  providers, subscriptions, width,
}: {
  providers: ProviderData[]
  subscriptions: Record<string, { monthlyCost: number; plan: string }> | undefined
  width: number
}) {
  const colW = { name: 20, tokens: 12, apiCost: 10, subCost: 10, sessions: 8, models: 7 }
  const header = [
    padRight("Provider", colW.name),
    padLeft("Tokens", colW.tokens),
    padLeft("API Cost", colW.apiCost),
    padLeft("Sub/mo", colW.subCost),
    padLeft("Sessions", colW.sessions),
    padLeft("Models", colW.models),
  ].join("  ")
  const sep = "─".repeat(Math.min(header.length, width - 4))

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text fg={theme.accent.primary}>{header}</text>
      <text fg={theme.border.default}>{sep}</text>
      {providers.map((p) => {
        const color = (theme.provider as Record<string, string>)[p.provider] || theme.fg.default
        const sub = subscriptions?.[p.provider]
        const subCost = sub && sub.monthlyCost > 0 ? formatCost(sub.monthlyCost) : "—"
        const row = [
          padRight(`● ${p.displayName}`, colW.name),
          padLeft(formatTokens(p.totalTokens), colW.tokens),
          padLeft(formatCost(p.totalCostUSD), colW.apiCost),
          padLeft(subCost, colW.subCost),
          padLeft(String(p.totalSessions), colW.sessions),
          padLeft(String(p.models.length), colW.models),
        ].join("  ")
        return <text key={p.provider}><span fg={color}>{row}</span></text>
      })}
    </box>
  )
}

function TokenDistribution({ providers, width }: { providers: ProviderData[]; width: number }) {
  const maxTokens = Math.max(...providers.map((p) => p.totalTokens), 1)
  const barW = Math.max(width - 40, 20)
  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      {providers.map((p) => {
        const color = (theme.provider as Record<string, string>)[p.provider] || theme.fg.default
        const filled = Math.round((p.totalTokens / maxTokens) * barW)
        const bar = "█".repeat(filled) + "░".repeat(barW - filled)
        return (
          <box key={p.provider} flexDirection="row">
            <text width={18}><span fg={color}>{padRight(p.displayName, 18)}</span></text>
            <text>
              <span fg={color}>{bar}</span>
              {"  "}
              <span fg={theme.fg.muted}>{formatTokens(p.totalTokens)}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}

function CostDistribution({
  providers, subscriptions, width,
}: {
  providers: ProviderData[]
  subscriptions: Record<string, { monthlyCost: number }> | undefined
  width: number
}) {
  const maxCost = Math.max(...providers.map((p) => p.totalCostUSD), 1)
  const barW = Math.max(width - 50, 15)
  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      {providers.map((p) => {
        const color = (theme.provider as Record<string, string>)[p.provider] || theme.fg.default
        const filled = Math.round((p.totalCostUSD / maxCost) * barW)
        const bar = "█".repeat(filled) + "░".repeat(barW - filled)
        const sub = subscriptions?.[p.provider]
        const ratio = sub && sub.monthlyCost > 0
          ? ` (${(p.totalCostUSD / sub.monthlyCost).toFixed(1)}x value)`
          : sub && sub.monthlyCost === 0
            ? " (free)"
            : ""
        return (
          <box key={p.provider} flexDirection="row">
            <text width={18}><span fg={color}>{padRight(p.displayName, 18)}</span></text>
            <text>
              <span fg={theme.status.warning}>{bar}</span>
              {"  "}
              <span fg={theme.fg.muted}>{formatCost(p.totalCostUSD)}</span>
              <span fg={theme.accent.tertiary}>{ratio}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}
