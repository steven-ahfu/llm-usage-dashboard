import React from "react"
import { theme } from "../theme"
import type { DashboardData, ProviderData } from "../data"
import { formatTokens, padRight, padLeft, truncate, shortDate } from "../format"

export function ProjectsTab({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  const range = data.dataRange
  const rangeLabel = range?.from ? ` (${shortDate(range.from)} – ${shortDate(range.to)})` : ""
  return (
    <box flexDirection="column" width={width} height={height} gap={1}>
      <text fg={theme.fg.muted}>{"  Ranked by session file size — proxy for activity"}{rangeLabel}</text>
      {data.providers
        .filter((p) => p.projects.length > 0)
        .map((p) => <ProviderProjects key={p.provider} provider={p} width={width} />)}
    </box>
  )
}

function ProviderProjects({ provider, width }: { provider: ProviderData; width: number }) {
  const color = (theme.provider as Record<string, string>)[provider.provider] || theme.fg.default
  const projects = provider.projects.slice(0, 10)
  const maxTokens = Math.max(...projects.map((p) => p.tokens || p.sizeBytes || 0), 1)
  const nameW = Math.min(35, Math.floor(width * 0.3))
  const barW = Math.max(width - nameW - 30, 10)
  const sep = "─".repeat(Math.min(width - 4, nameW + 14 + barW + 4))

  const barColors = [
    theme.accent.primary,
    theme.accent.secondary,
    theme.accent.tertiary,
    theme.chart.bar4,
    theme.status.warning,
    theme.status.info,
  ]

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text><span fg={color}><strong>{"● "}{provider.displayName}{" — Top Projects"}</strong></span></text>
      <text fg={theme.accent.primary}>
        {padRight("  #  Project", nameW + 5)}{padLeft("Usage", 14)}
      </text>
      <text fg={theme.border.default}>{sep}</text>
      {projects.map((proj, i) => {
        const value = proj.tokens || proj.sizeBytes || 0
        const pct = maxTokens > 0 ? value / maxTokens : 0
        const filled = Math.round(pct * barW)
        const bar = "█".repeat(filled) + "░".repeat(barW - filled)
        const rank = String(i + 1).padStart(2, " ")
        const name = truncate(proj.project, nameW)
        const valStr = proj.tokens
          ? formatTokens(proj.tokens)
          : proj.sizeBytes
            ? `${(proj.sizeBytes / 1024).toFixed(0)}KB`
            : "—"
        const sessStr = proj.sessions ? ` (${proj.sessions}s)` : ""
        const barColor = barColors[i % barColors.length]!
        return (
          <box key={`${proj.project}-${i}`} flexDirection="row">
            <text>
              <span fg={theme.fg.muted}>{`  ${rank}  `}</span>
              <span fg={theme.fg.emphasis}>{padRight(name, nameW)}</span>
              <span fg={theme.fg.muted}>{padLeft(valStr + sessStr, 14)}</span>
              {"  "}
              <span fg={barColor}>{bar}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}
