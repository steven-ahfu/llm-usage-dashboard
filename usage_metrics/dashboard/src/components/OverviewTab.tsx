import React from "react"
import { theme } from "../theme"
import type { DashboardData, ProviderData } from "../data"
import { formatTokens, formatCost, sparkline, padRight, padLeft } from "../format"

export function OverviewTab({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  const leftW = Math.floor(width * 0.42)
  const rightW = width - leftW - 2

  return (
    <box flexDirection="row" width={width} height={height} gap={1}>
      <box flexDirection="column" width={leftW} gap={0}>
        <text fg={theme.fg.emphasis}><strong>{"  PROVIDER BREAKDOWN"}</strong></text>
        {data.providers.map((p) => (
          <ProviderCard key={p.provider} provider={p} width={leftW} allProviders={data.providers} subscription={data.subscriptions?.[p.provider]} />
        ))}
        <box height={1} />
        <text fg={theme.fg.emphasis}><strong>{"  PROVIDER AVAILABILITY"}</strong></text>
        <AvailabilitySection data={data} width={leftW} />
      </box>

      <box flexDirection="column" width={rightW} gap={0}>
        <text fg={theme.fg.emphasis}><strong>{"  14-DAY TOKEN ACTIVITY"}</strong></text>
        <DailyMiniChart data={data} width={rightW} height={Math.max(height - 14, 8)} />
        <box height={1} />
        <text fg={theme.fg.emphasis}><strong>{"  APP USAGE BREAKOUT"}</strong></text>
        <AppBreakout data={data} width={rightW} />
      </box>
    </box>
  )
}

function ProviderCard({
  provider, width, allProviders, subscription,
}: {
  provider: ProviderData
  width: number
  allProviders: ProviderData[]
  subscription?: { monthlyCost: number; plan: string }
}) {
  const color = (theme.provider as Record<string, string>)[provider.provider] || theme.fg.default
  const totalAll = allProviders.reduce((s, p) => s + p.totalTokens, 0)
  const pct = totalAll > 0 ? (provider.totalTokens / totalAll) * 100 : 0
  const spark = sparkline(provider.daily.slice(-20).map((d) => d.tokens))
  const subLabel = subscription ? subscription.plan : ""

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <box flexDirection="row" justifyContent="space-between">
        <text><span fg={color}><strong>{"● "}{provider.displayName}</strong></span></text>
        <text><span fg={theme.fg.muted}>{pct.toFixed(1)}{"% of total"}</span></text>
      </box>
      <box flexDirection="row" gap={2}>
        <text>
          <span fg={theme.fg.muted}>{"Tokens "}</span>
          <span fg={theme.fg.emphasis}>{formatTokens(provider.totalTokens)}</span>
        </text>
        <text>
          <span fg={theme.fg.muted}>{"Cost "}</span>
          <span fg={theme.status.warning}>{formatCost(provider.totalCostUSD)}</span>
        </text>
        {subLabel && (
          <text>
            <span fg={theme.fg.muted}>{"Sub "}</span>
            <span fg={theme.accent.tertiary}>{subLabel}</span>
          </text>
        )}
      </box>
      <text>
        <span fg={theme.fg.muted}>{"Activity "}</span>
        <span fg={color}>{spark || "no data"}</span>
      </text>
    </box>
  )
}

function AvailabilitySection({ data, width }: { data: DashboardData; width: number }) {
  const availability = data.availability || {}
  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      {Object.entries(availability).map(([prov, info]) => {
        const color = (theme.provider as Record<string, string>)[prov] || theme.fg.default
        const statusColor = info.available ? theme.status.success : theme.status.error
        const statusIcon = info.available ? "●" : "○"

        if (info.dailyBudget && info.dailyBudget > 0) {
          const remaining = info.todayRemaining || 0
          const budget = info.dailyBudget
          const pct = budget > 0 ? remaining / budget : 0
          const barW = Math.max(width - 32, 8)
          const filled = Math.round(pct * barW)
          const bar = "━".repeat(filled) + "╌".repeat(barW - filled)
          const barColor = pct > 0.5 ? theme.status.success : pct > 0.2 ? theme.status.warning : theme.status.error
          return (
            <box key={prov} flexDirection="column">
              <box flexDirection="row" gap={1}>
                <text width={2}><span fg={statusColor}>{statusIcon}</span></text>
                <text>
                  <span fg={color}>{info.plan}</span>
                  <span fg={theme.fg.muted}>{" ↻ "}{info.refreshes}</span>
                </text>
              </box>
              <box flexDirection="row" gap={1}>
                <text width={2}>{" "}</text>
                <text>
                  <span fg={barColor}>{bar}</span>
                  {" "}
                  <span fg={theme.fg.emphasis}>{`$${remaining.toFixed(2)}`}</span>
                  <span fg={theme.fg.muted}>{`/$${budget.toFixed(2)}`}</span>
                </text>
              </box>
            </box>
          )
        }

        return (
          <box key={prov} flexDirection="row" gap={1}>
            <text width={2}><span fg={statusColor}>{statusIcon}</span></text>
            <text width={18}><span fg={color}>{padRight(info.plan, 18)}</span></text>
            <text><span fg={theme.fg.muted}>{"↻ "}{info.refreshes}</span></text>
          </box>
        )
      })}
    </box>
  )
}

function AppBreakout({ data, width }: { data: DashboardData; width: number }) {
  const apps = data.appBreakout || []
  if (apps.length === 0) return null

  const merged: Record<string, { tokens: number; sessions: number }> = {}
  for (const a of apps) {
    if (!merged[a.app]) merged[a.app] = { tokens: 0, sessions: 0 }
    merged[a.app]!.tokens += a.tokens
    merged[a.app]!.sessions += a.sessions
  }
  const sorted = Object.entries(merged).sort((a, b) => b[1].tokens - a[1].tokens)
  const maxTokens = Math.max(...sorted.map(([, v]) => v.tokens), 1)
  const barW = Math.max(width - 40, 8)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      {sorted.map(([app, v]) => {
        const pct = maxTokens > 0 ? v.tokens / maxTokens : 0
        const filled = Math.round(pct * barW)
        const bar = "█".repeat(filled) + "░".repeat(barW - filled)
        let color: string = theme.fg.default
        if (app.toLowerCase().includes("claude")) color = theme.provider.claude
        else if (app.toLowerCase().includes("codex") || app.toLowerCase().includes("openai")) color = theme.provider.codex
        else if (app.toLowerCase().includes("gemini")) color = theme.provider.gemini
        else color = theme.accent.primary
        return (
          <box key={app} flexDirection="row">
            <text width={22}><span fg={color}>{padRight(app, 22)}</span></text>
            <text>
              <span fg={color}>{bar}</span>
              {"  "}
              <span fg={theme.fg.muted}>{formatTokens(v.tokens)}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}

function DailyMiniChart({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  const chart = data.dailyChart
  const maxTokens = Math.max(...chart.map((d) => d.tokens), 1)
  const barW = Math.max(Math.floor((width - 10) / chart.length) - 1, 1)
  const chartH = Math.min(height - 3, 12)
  const rows: string[] = []

  for (let row = chartH; row >= 1; row--) {
    const threshold = (row / chartH) * maxTokens
    let line = ""
    for (const day of chart) {
      const ch = day.tokens >= threshold ? "█" : day.tokens >= threshold * 0.5 ? "▄" : " "
      line += ch.repeat(barW) + " "
    }
    rows.push(line)
  }

  const labels = chart.map((d) => {
    const dt = new Date(d.date + "T00:00:00")
    return padRight(String(dt.getDate()), barW)
  }).join(" ")

  // Build provider legend from what's actually present
  const providerColors = theme.provider as Record<string, string>
  const legendProviders = data.providers.filter(p => p.totalTokens > 0)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" paddingX={1}>
      <text fg={theme.fg.muted}>{"  max: "}{formatTokens(maxTokens)}</text>
      {rows.map((row, i) => (
        <text key={i}><span fg={theme.chart.bar1}>{row}</span></text>
      ))}
      <text fg={theme.fg.muted}>{labels}</text>
      <box flexDirection="row" gap={2}>
        <text>
          {legendProviders.map((p, i) => (
            <span key={p.provider}>
              {i > 0 ? "  " : ""}
              <span fg={providerColors[p.provider] ?? theme.fg.muted}>{"█ "}{p.displayName}</span>
            </span>
          ))}
        </text>
      </box>
    </box>
  )
}
