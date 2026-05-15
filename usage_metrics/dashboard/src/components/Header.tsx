import React from "react"
import { theme } from "../theme"
import type { AggregateData } from "../data"
import { formatTokens, formatCost, formatNumber, shortDate } from "../format"

interface HeaderProps {
  aggregate: AggregateData
  generated: string
  dataRange?: { from: string; to: string }
  width: number
}

export function Header({ aggregate, generated, dataRange, width }: HeaderProps) {
  const genTime = generated ? new Date(generated).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }) : ""

  const rangeLabel = dataRange?.from
    ? `${shortDate(dataRange.from)} – ${shortDate(dataRange.to)}`
    : ""

  const valueLabel = aggregate.totalMonthlySub > 0
    ? `${aggregate.valueRatio.toFixed(1)}x`
    : "∞"

  return (
    <box flexDirection="column" width={width}>
      <box flexDirection="row" justifyContent="space-between" width={width}>
        <text>
          <span fg={theme.accent.primary}>{"▀▀▀"}</span>
          {"  "}
          <span fg={theme.fg.emphasis}>{"LLM USAGE DASHBOARD"}</span>
          {"  "}
          <span fg={theme.accent.primary}>{"▀▀▀"}</span>
        </text>
        <text fg={theme.fg.muted}>
          {rangeLabel ? `Data: ${rangeLabel}  ` : ""}
          {genTime ? `Updated ${genTime}` : ""}
        </text>
      </box>
      <box height={1} />
      <box flexDirection="row" gap={2} width={width}>
        <StatCard label="TOTAL TOKENS" value={formatTokens(aggregate.totalTokens)} color={theme.accent.primary} />
        <StatCard label="EST. API COST" value={formatCost(aggregate.totalCostUSD)} color={theme.status.warning} />
        <StatCard label="MY COST" value={`${formatCost(aggregate.totalMonthlySub)}/mo`} color={theme.accent.tertiary} />
        <StatCard
          label="VALUE RATIO"
          value={valueLabel}
          color={aggregate.valueRatio >= 1 ? theme.accent.tertiary : theme.status.error}
        />
        <StatCard label="SESSIONS" value={formatNumber(aggregate.totalSessions)} color={theme.accent.secondary} />
      </box>
    </box>
  )
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <box
      flexDirection="column" flexGrow={1} border borderStyle="rounded"
      borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      paddingX={2} paddingY={0}
    >
      <text fg={theme.fg.muted}>{label}</text>
      <text><span fg={color}><strong>{value}</strong></span></text>
    </box>
  )
}
