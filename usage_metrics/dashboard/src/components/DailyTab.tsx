import React from "react"
import { theme } from "../theme"
import type { DashboardData } from "../data"
import { formatTokens, formatCost, padRight, padLeft, shortDate, progressBar } from "../format"

export function DailyTab({ data, width, height }: { data: DashboardData; width: number; height: number }) {
  const range = data.dataRange
  const rangeLabel = range?.from ? ` (${shortDate(range.from)} – ${shortDate(range.to)})` : ""
  const leftW = Math.floor(width * 0.55)
  const rightW = width - leftW - 2
  const metrics = buildDailyMetrics(data)
  const latest = metrics[metrics.length - 1]
  const recent = metrics.slice(-7)
  const avg = averageMetrics(recent)

  return (
    <box flexDirection="column" width={width} height={height} gap={1}>
      <box flexDirection="row" width={width} gap={1}>
        <box flexDirection="column" width={leftW} gap={1}>
          <text fg={theme.fg.emphasis}>
            <strong>{"  DAILY BREAKDOWN"}</strong>
            <span fg={theme.fg.muted}>{rangeLabel}</span>
          </text>
          <DailyTable metrics={metrics} width={leftW} />
          <ProviderDayPanel data={data} latestDate={latest?.date} width={leftW} />
        </box>
        <box flexDirection="column" width={rightW} gap={1}>
          <box height={1} />
          <CurrentDayPanel latest={latest} avg={avg} width={rightW} />
          <WeekOverWeekPanel metrics={metrics} width={rightW} />
        </box>
      </box>
    </box>
  )
}

interface DailyMetric {
  date: string
  tokens: number
  sessions: number
  messages: number
  costUSD: number
  savedUSD: number
  savedTokens: number
}

function buildDailyMetrics(data: DashboardData): DailyMetric[] {
  const totalTokens = data.aggregate.totalTokens || 1
  const totalSavings = data.cacheSavings?.savedCostUSD ?? 0
  const totalSavedTokens = data.cacheSavings?.totalCacheReadTokens ?? 0
  const costByDate = new Map<string, number>()

  for (const provider of data.providers) {
    const providerTotal = provider.totalTokens || 1
    for (const day of provider.daily) {
      costByDate.set(day.date, (costByDate.get(day.date) || 0) + ((day.tokens || 0) / providerTotal) * provider.totalCostUSD)
    }
  }

  return data.dailyChart.map((day) => ({
    date: day.date,
    tokens: day.tokens || 0,
    sessions: day.sessions || 0,
    messages: day.messages || 0,
    costUSD: costByDate.get(day.date) ?? ((day.tokens || 0) / totalTokens) * data.aggregate.totalCostUSD,
    savedUSD: totalSavings > 0 ? ((day.tokens || 0) / totalTokens) * totalSavings : 0,
    savedTokens: totalSavedTokens > 0 ? Math.round(((day.tokens || 0) / totalTokens) * totalSavedTokens) : 0,
  }))
}

function averageMetrics(metrics: DailyMetric[]): DailyMetric {
  const count = Math.max(metrics.length, 1)
  return {
    date: "7-day avg",
    tokens: Math.round(metrics.reduce((sum, d) => sum + d.tokens, 0) / count),
    sessions: Math.round(metrics.reduce((sum, d) => sum + d.sessions, 0) / count),
    messages: Math.round(metrics.reduce((sum, d) => sum + d.messages, 0) / count),
    costUSD: metrics.reduce((sum, d) => sum + d.costUSD, 0) / count,
    savedUSD: metrics.reduce((sum, d) => sum + d.savedUSD, 0) / count,
    savedTokens: Math.round(metrics.reduce((sum, d) => sum + d.savedTokens, 0) / count),
  }
}

function CurrentDayPanel({ latest, avg, width }: { latest?: DailyMetric; avg: DailyMetric; width: number }) {
  if (!latest) {
    return (
      <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
        flexDirection="column" width={width} paddingX={1}>
        <text fg={theme.fg.muted}>{"No daily data"}</text>
      </box>
    )
  }

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text fg={theme.accent.primary}><strong>{`Latest day: ${shortDate(latest.date)}`}</strong></text>
      <MetricLine label="Tokens" current={formatTokens(latest.tokens)} avg={formatTokens(avg.tokens)} />
      <MetricLine label="Cost" current={formatCost(latest.costUSD)} avg={formatCost(avg.costUSD)} color={theme.status.warning} />
      <MetricLine label="Savings" current={formatCost(latest.savedUSD)} avg={formatCost(avg.savedUSD)} color={theme.status.success} />
      <MetricLine label="Saved tok" current={latest.savedTokens > 0 ? formatTokens(latest.savedTokens) : "—"} avg={avg.savedTokens > 0 ? formatTokens(avg.savedTokens) : "—"} color={theme.status.success} />
      <MetricLine label="Sessions" current={String(latest.sessions)} avg={String(avg.sessions)} color={theme.accent.secondary} />
      <MetricLine label="Messages" current={String(latest.messages)} avg={String(avg.messages)} color={theme.fg.default} />
    </box>
  )
}

function MetricLine({ label, current, avg, color = theme.accent.primary }: { label: string; current: string; avg: string; color?: string }) {
  return (
    <text>
      <span fg={theme.fg.muted}>{padRight(label, 10)}</span>
      <span fg={color}>{padLeft(current, 10)}</span>
      <span fg={theme.fg.muted}>{"  avg "}</span>
      <span fg={theme.fg.default}>{avg}</span>
    </text>
  )
}

function ProviderDayPanel({ data, latestDate, width }: { data: DashboardData; latestDate?: string; width: number }) {
  const rows = data.providers.map((provider) => {
    const day = latestDate ? provider.daily.find((entry) => entry.date === latestDate) : undefined
    return {
      provider: provider.provider,
      displayName: provider.displayName,
      tokens: day?.tokens || 0,
      costUSD: provider.totalTokens > 0 ? ((day?.tokens || 0) / provider.totalTokens) * provider.totalCostUSD : 0,
    }
  }).filter((row) => row.tokens > 0).sort((a, b) => b.tokens - a.tokens)
  const maxTokens = Math.max(...rows.map((row) => row.tokens), 1)
  const barW = Math.max(width - 34, 8)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text fg={theme.accent.primary}><strong>{"Provider split"}</strong></text>
      {rows.map((row, index) => {
        const color = (theme.provider as Record<string, string>)[row.provider] ?? theme.fg.default
        return (
          <box key={row.provider} flexDirection="column">
            {index > 0 && <box height={1} />}
            <text>
              <span fg={color}>{padRight(row.displayName, 16)}</span>
              <span fg={theme.accent.primary}>{progressBar(row.tokens / maxTokens, barW)}</span>
              <span fg={theme.fg.default}>{padLeft(formatTokens(row.tokens), 9)}</span>
              <span fg={theme.status.warning}>{padLeft(formatCost(row.costUSD), 9)}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}

function WeekOverWeekPanel({ metrics, width }: { metrics: DailyMetric[]; width: number }) {
  const current = metrics.slice(-7)
  const prior = metrics.slice(-14, -7)
  if (current.length === 0 || prior.length === 0) return null

  const currentTotal = current.reduce((sum, day) => sum + day.tokens, 0)
  const priorTotal = prior.reduce((sum, day) => sum + day.tokens, 0)
  const delta = priorTotal > 0 ? ((currentTotal - priorTotal) / priorTotal) * 100 : 0
  const deltaColor = delta >= 0 ? theme.status.warning : theme.status.success
  const categories = current.map((day) => shortDate(day.date))
  const chart = buildTerminalLineChart({
    width: Math.max(width - 4, 28),
    height: 7,
    categories,
    series: [
      { name: "This", data: current.map((day) => day.tokens) },
      { name: "Prior", data: prior.map((day) => day.tokens) },
    ],
  })

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text>
        <span fg={theme.accent.primary}><strong>{"Week over week tokens"}</strong></span>
        <span fg={theme.fg.muted}>{"  last 7 vs prior 7"}</span>
      </text>
      <text>
        <span fg={theme.accent.primary}>{padRight("This", 7)}</span>
        <span fg={theme.fg.default}>{padLeft(formatTokens(currentTotal), 10)}</span>
        <span fg={deltaColor}>{padLeft(`${delta >= 0 ? "+" : ""}${delta.toFixed(0)}%`, 8)}</span>
      </text>
      <text>
        <span fg={theme.chart.bar4}>{padRight("Prior", 7)}</span>
        <span fg={theme.fg.default}>{padLeft(formatTokens(priorTotal), 10)}</span>
      </text>
      <box flexDirection="row" gap={1}>
        <text fg={theme.chart.bar1}>{"--- This wk"}</text>
        <text fg={theme.chart.bar4}>{"--- Prior wk"}</text>
      </box>
      {chart.rows.map((row, index) => (
        <text key={`chart-${index}`}>
          <span fg={theme.fg.muted}>{row.yLabel}</span>
          <span fg={theme.border.default}>{" │"}</span>
          {row.cells.map((cell, cellIndex) => (
            <span
              key={`${index}-${cellIndex}`}
              fg={
                cell.series === "This" ? theme.chart.bar1 :
                cell.series === "Prior" ? theme.chart.bar4 :
                theme.border.default
              }
            >
              {cell.char}
            </span>
          ))}
        </text>
      ))}
      <text>
        <span fg={theme.fg.muted}>{"      "}</span>
        <span fg={theme.border.default}>{"└"}</span>
        <span fg={theme.border.default}>{"─".repeat(chart.plotWidth)}</span>
      </text>
      <text>
        <span fg={theme.fg.muted}>{"       "}</span>
        <span fg={theme.fg.muted}>{chart.xLabels}</span>
      </text>
    </box>
  )
}

interface TerminalLineSeries {
  name: string
  data: number[]
}

function buildTerminalLineChart({
  width,
  height,
  categories,
  series,
}: {
  width: number
  height: number
  categories: string[]
  series: TerminalLineSeries[]
}): { rows: { yLabel: string; cells: { char: string; series?: string }[] }[]; xLabels: string; plotWidth: number } {
  const yLabelW = 5
  const plotWidth = Math.max(width - yLabelW - 2, categories.length * 3)
  const allValues = series.flatMap((item) => item.data)
  const max = Math.max(...allValues, 1)
  const min = Math.min(...allValues, 0)
  const span = Math.max(max - min, 1)
  const rows = Array.from({ length: height }, () =>
    Array.from({ length: plotWidth }, () => ({
      char: " " as string,
      series: undefined as string | undefined,
    })),
  )

  for (const item of series) {
    const points = item.data.map((value, index) => ({
      x: Math.round((index / Math.max(item.data.length - 1, 1)) * (plotWidth - 1)),
      y: height - 1 - Math.round(((value - min) / span) * (height - 1)),
    }))

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!
      const b = points[i + 1]!
      const from = Math.min(a.x, b.x)
      const to = Math.max(a.x, b.x)
      for (let x = from; x <= to; x++) {
        const pct = a.x === b.x ? 0 : (x - a.x) / (b.x - a.x)
        const y = Math.round(a.y + (b.y - a.y) * pct)
        const existing = rows[y]?.[x]
        if (existing) {
          existing.char = lineGlyph(a.y, b.y)
          existing.series = item.name
        }
      }
    }
  }

  const renderedRows = rows.map((cells, index) => {
    const value = max - (span * index) / Math.max(height - 1, 1)
    return {
      yLabel: padLeft(formatTokens(value), yLabelW),
      cells,
    }
  })

  const labelChars = Array.from({ length: plotWidth }, () => " ")
  categories.forEach((label, index) => {
    const x = Math.round((index / Math.max(categories.length - 1, 1)) * (plotWidth - 1))
    for (let i = 0; i < Math.min(label.length, 5) && x + i < labelChars.length; i++) {
      labelChars[x + i] = label[i] ?? " "
    }
  })

  return { rows: renderedRows, xLabels: labelChars.join(""), plotWidth }
}

function lineGlyph(fromY: number, toY: number): string {
  return "-"
}

function DailyTable({ metrics, width }: { metrics: DailyMetric[]; width: number }) {
  const chart = [...metrics].reverse()
  const colW = { date: 8, tokens: 10, cost: 9, saved: 9, sess: 6, msgs: 7 }
  const header = [
    padRight("Date", colW.date),
    padLeft("Tokens", colW.tokens),
    padLeft("Cost", colW.cost),
    padLeft("Saved", colW.saved),
    padLeft("Sess", colW.sess),
    padLeft("Msgs", colW.msgs),
  ].join(" ")
  const sep = "─".repeat(Math.min(header.length, width - 4))

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" paddingX={1}>
      <text fg={theme.accent.primary}>{header}</text>
      <text fg={theme.border.default}>{sep}</text>
      {chart.map((day) => {
        const isToday = day.date === new Date().toISOString().slice(0, 10)
        const fg = isToday ? theme.fg.emphasis : theme.fg.default
        const row = [
          padRight(shortDate(day.date), colW.date),
          padLeft(day.tokens > 0 ? formatTokens(day.tokens) : "—", colW.tokens),
          padLeft(formatCost(day.costUSD), colW.cost),
          padLeft(day.savedUSD > 0 ? formatCost(day.savedUSD) : "—", colW.saved),
          padLeft(String(day.sessions || 0), colW.sess),
          padLeft(String(day.messages || 0), colW.msgs),
        ].join(" ")
        return (
          <text key={day.date}>
            <span fg={fg}>{isToday ? "▸ " : "  "}{row}</span>
          </text>
        )
      })}
    </box>
  )
}
