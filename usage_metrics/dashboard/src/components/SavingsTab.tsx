import React from "react"
import { theme } from "../theme"
import type { DashboardData, CacheSavings, ProjectCacheSavingsEntry, ProviderData } from "../data"
import { formatTokens, formatCost, padRight, padLeft, truncate, progressBar } from "../format"

export function SavingsTab({ data, width, height, scrollOffset = 0 }: {
  data: DashboardData
  width: number
  height: number
  scrollOffset?: number
}) {
  const leftW = Math.floor(width * 0.5)
  const rightW = width - leftW - 2

  return (
    <scrollbox {...({ scrollTop: scrollOffset, scrollY: true, width, height } as any)}>
      <box flexDirection="column" width={width} gap={1}>
        <RoiHeadline data={data} width={width} />
        <box flexDirection="row" width={width} gap={1}>
          <box flexDirection="column" width={leftW} gap={1}>
            <CacheSection cache={data.cacheSavings} width={leftW} />
          </box>
          <box flexDirection="column" width={rightW} gap={1}>
            <ProviderSavingsSection providers={data.providers} width={rightW} />
            <ProjectCacheSavingsSection entries={data.projectCacheSavings?.filter(e => e.hitRate > 0)} width={rightW} />
          </box>
        </box>
      </box>
    </scrollbox>
  )
}

const CLAUDE_OUTPUT_PRICING: Record<string, number> = {
  "claude-opus-4-7":            75.00,
  "claude-opus-4-6":            75.00,
  "claude-sonnet-4-6":          15.00,
  "claude-sonnet-4-5-20250929": 15.00,
  "claude-sonnet-4-20250514":   15.00,
  "claude-haiku-4-5-20251001":   4.00,
}
const CLAUDE_INPUT_PRICING: Record<string, number> = {
  "claude-opus-4-7":            15.00,
  "claude-opus-4-6":            15.00,
  "claude-sonnet-4-6":           3.00,
  "claude-sonnet-4-5-20250929":  3.00,
  "claude-sonnet-4-20250514":    3.00,
  "claude-haiku-4-5-20251001":   0.80,
}

function computeRoi(data: DashboardData) {
  const claudeProvider = data.providers.find(p => p.provider === "claude")
  if (!claudeProvider) return null

  let apiValueWithCache = 0
  let apiValueNoCache = 0
  let totalOutputTokens = 0
  let totalOutputValue = 0

  for (const m of claudeProvider.models) {
    const outRate = CLAUDE_OUTPUT_PRICING[m.model] ?? 15.0
    const inRate = CLAUDE_INPUT_PRICING[m.model] ?? 3.0
    const cacheReadRate = inRate * 0.1
    const cacheWriteRate = inRate * 1.25
    const inp = m.inputTokens ?? 0
    const out = m.outputTokens ?? 0
    const cr = m.cacheReadTokens ?? 0
    const cw = m.cacheWriteTokens ?? 0

    apiValueWithCache += (inp / 1e6) * inRate + (out / 1e6) * outRate + (cr / 1e6) * cacheReadRate + (cw / 1e6) * cacheWriteRate
    apiValueNoCache += ((inp + cr + cw) / 1e6) * inRate + (out / 1e6) * outRate
    totalOutputTokens += out
    totalOutputValue += (out / 1e6) * outRate
  }

  const sub = data.subscriptions?.["claude"]?.monthlyCost ?? 0
  return {
    apiValueWithCache, apiValueNoCache, totalOutputTokens, totalOutputValue, sub,
    roiWithCache: sub > 0 ? apiValueWithCache / sub : 0,
    optimizationSavings: apiValueNoCache - apiValueWithCache,
  }
}

function RoiHeadline({ data, width }: { data: DashboardData; width: number }) {
  const roi = computeRoi(data)
  if (!roi || roi.apiValueWithCache === 0) return null
  const colW = Math.floor((width - 4) / 2)

  return (
    <box border borderStyle="rounded" borderColor={theme.accent.primary} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text><span fg={theme.accent.primary}><strong>{"  API EQUIVALENT VALUE"}</strong></span></text>
      <box height={1} />
      <box flexDirection="row" width={width - 4}>
        <box flexDirection="column" width={colW} paddingX={1}>
          <text fg={theme.fg.emphasis}><strong>{"Without Optimization"}</strong></text>
          <text>
            <span fg={theme.fg.muted}>{formatCost(roi.apiValueNoCache)}</span>
            <span fg={theme.fg.muted}>{" uncached equiv"}</span>
          </text>
          <text>
            <span fg={theme.fg.muted}>{"Optimization saved  "}</span>
            <span fg={theme.accent.tertiary}><strong>{formatCost(roi.optimizationSavings)}</strong></span>
          </text>
        </box>
        <box flexDirection="column" width={colW} paddingX={1}>
          <text fg={theme.fg.emphasis}><strong>{"Output Value"}</strong></text>
          <text>
            <span fg={theme.fg.muted}>{formatTokens(roi.totalOutputTokens)}</span>
            <span fg={theme.fg.muted}>{" tokens generated"}</span>
          </text>
          <text>
            <span fg={theme.fg.muted}>{"API value  "}</span>
            <span fg={theme.accent.secondary}>{formatCost(roi.totalOutputValue)}</span>
          </text>
        </box>
      </box>
    </box>
  )
}

function CacheSection({ cache, width }: { cache: CacheSavings | undefined; width: number }) {
  if (!cache || (cache.totalCacheReadTokens === 0 && cache.totalCacheWriteTokens === 0)) return null
  const barW = Math.max(width - 52, 8)
  const maxSaved = Math.max(...cache.models.map((m) => m.savedCostUSD), 1)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text><span fg={theme.provider.claude}><strong>{"● CLAUDE PROMPT CACHE SAVINGS"}</strong></span></text>
      <box height={1} />
      <box flexDirection="row" gap={3}>
        <text>
          <span fg={theme.fg.muted}>{"Cache reads  "}</span>
          <span fg={theme.accent.tertiary}>{formatTokens(cache.totalCacheReadTokens)}</span>
        </text>
        <text>
          <span fg={theme.fg.muted}>{"Cache writes "}</span>
          <span fg={theme.accent.secondary}>{formatTokens(cache.totalCacheWriteTokens)}</span>
        </text>
        <text>
          <span fg={theme.fg.muted}>{"Saved        "}</span>
          <span fg={theme.status.success}><strong>{formatCost(cache.savedCostUSD)}</strong></span>
        </text>
      </box>
      <box height={1} />
      <text fg={theme.accent.primary}>
        {padRight("  Model", 32)}{padLeft("Hit%", 6)}{padLeft("Saved", 10)}{"  Bar"}
      </text>
      <text fg={theme.border.default}>{"─".repeat(Math.min(width - 4, 52 + barW))}</text>
      {cache.models.map((m, i) => {
        const bar = progressBar(m.savedCostUSD / maxSaved, barW)
        const hitColor = m.hitRate >= 80 ? theme.status.success : m.hitRate >= 50 ? theme.status.warning : theme.status.error
        return (
          <box key={m.model} flexDirection="row">
            <text>
              <span fg={theme.fg.muted}>{`  ${String(i + 1).padStart(2)}  `}</span>
              <span fg={theme.provider.claude}>{padRight(truncate(m.model, 28), 28)}</span>
              <span fg={hitColor}>{padLeft(`${m.hitRate.toFixed(0)}%`, 6)}</span>
              <span fg={theme.status.success}>{padLeft(formatCost(m.savedCostUSD), 10)}</span>
              {"  "}
              <span fg={theme.accent.tertiary}>{bar}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}

function ProjectCacheSavingsSection({ entries, width }: { entries: ProjectCacheSavingsEntry[] | undefined; width: number }) {
  if (!entries || entries.length === 0) return null
  const maxOutput = Math.max(...entries.map((e) => e.outputValueUSD ?? 0), 1)
  const barW = Math.max(width - 58, 8)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text>
        <span fg={theme.status.success}><strong>{"● OUTPUT VALUE BY PROJECT"}</strong></span>
        <span fg={theme.fg.muted}>{" — sorted by output generated"}</span>
      </text>
      <box height={1} />
      <text fg={theme.accent.primary}>
        {padRight("  Project", 28)}{padLeft("Out$", 8)}{padLeft("Hit%", 6)}{padLeft("CacheSaved", 11)}{"  Bar"}
      </text>
      <text fg={theme.border.default}>{"─".repeat(Math.min(width - 4, 57 + barW))}</text>
      {entries.map((e, i) => {
        const bar = progressBar((e.outputValueUSD ?? 0) / maxOutput, barW)
        const hitColor = e.hitRate >= 80 ? theme.status.success : e.hitRate >= 50 ? theme.status.warning : theme.status.error
        return (
          <box key={e.project} flexDirection="row">
            <text>
              <span fg={theme.fg.muted}>{`  ${String(i + 1).padStart(2)}  `}</span>
              <span fg={theme.fg.emphasis}>{padRight(truncate(e.project, 24), 24)}</span>
              <span fg={theme.accent.secondary}>{padLeft(formatCost(e.outputValueUSD ?? 0), 8)}</span>
              <span fg={hitColor}>{padLeft(`${e.hitRate.toFixed(0)}%`, 6)}</span>
              <span fg={theme.status.success}>{padLeft(formatCost(e.savedCostUSD), 11)}</span>
              {"  "}
              <span fg={theme.accent.tertiary}>{bar}</span>
            </text>
          </box>
        )
      })}
    </box>
  )
}

function ProviderSavingsSection({ providers, width }: { providers: ProviderData[]; width: number }) {
  const active = providers.filter(p => p.totalCostUSD > 0 || p.totalTokens > 0)
  if (active.length === 0) return null

  const totalCost = active.reduce((s, p) => s + p.totalCostUSD, 0)
  const totalTokens = active.reduce((s, p) => s + p.totalTokens, 0)
  const maxCost = Math.max(...active.map(p => p.totalCostUSD), 1)
  const colW = { name: 18, tokens: 10, cost: 9, pct: 5 }
  const barW = Math.max(width - colW.name - colW.tokens - colW.cost - colW.pct - 8, 6)

  return (
    <box border borderStyle="rounded" borderColor={theme.border.default} backgroundColor={theme.bg.surface}
      flexDirection="column" width={width} paddingX={1}>
      <text fg={theme.fg.emphasis}><strong>{"● COST BY PROVIDER"}</strong></text>
      <box height={1} />
      <text fg={theme.accent.primary}>
        {padRight("Provider", colW.name)}{padLeft("Tokens", colW.tokens)}{padLeft("Cost", colW.cost)}{padLeft("%", colW.pct)}{"  Bar"}
      </text>
      <text fg={theme.border.default}>{"─".repeat(Math.min(width - 4, colW.name + colW.tokens + colW.cost + colW.pct + barW + 6))}</text>
      {[...active].sort((a, b) => b.totalCostUSD - a.totalCostUSD).map(p => {
        const color = (theme.provider as Record<string, string>)[p.provider] ?? theme.fg.default
        const pct = totalCost > 0 ? (p.totalCostUSD / totalCost) * 100 : 0
        const bar = progressBar(p.totalCostUSD / maxCost, barW)
        return (
          <box key={p.provider} flexDirection="row">
            <text>
              <span fg={color}>{padRight(p.displayName, colW.name)}</span>
              <span fg={theme.fg.muted}>{padLeft(formatTokens(p.totalTokens), colW.tokens)}</span>
              <span fg={theme.status.warning}>{padLeft(formatCost(p.totalCostUSD), colW.cost)}</span>
              <span fg={theme.fg.muted}>{padLeft(`${pct.toFixed(0)}%`, colW.pct)}</span>
              {"  "}
              <span fg={color}>{bar}</span>
            </text>
          </box>
        )
      })}
      <text fg={theme.border.default}>{"─".repeat(Math.min(width - 4, colW.name + colW.tokens + colW.cost + colW.pct + barW + 6))}</text>
      <text>
        <span fg={theme.fg.muted}>{padRight("TOTAL", colW.name)}</span>
        <span fg={theme.fg.emphasis}>{padLeft(formatTokens(totalTokens), colW.tokens)}</span>
        <span fg={theme.status.warning}>{padLeft(formatCost(totalCost), colW.cost)}</span>
      </text>
    </box>
  )
}
