import React, { useState, useEffect } from "react"
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { theme } from "./theme"
import { loadData, type DashboardData } from "./data"
import { Header } from "./components/Header"
import { TabBar, type TabId } from "./components/TabBar"
import { OverviewTab } from "./components/OverviewTab"
import { ProvidersTab } from "./components/ProvidersTab"
import { DailyTab } from "./components/DailyTab"
import { ProjectsTab } from "./components/ProjectsTab"
import { ModelsTab } from "./components/ModelsTab"
import { SavingsTab } from "./components/SavingsTab"
import { HelpOverlay } from "./components/HelpOverlay"

const TAB_ORDER: TabId[] = ["overview", "providers", "daily", "projects", "models", "savings"]

export function App() {
  const renderer = useRenderer()
  const { width, height } = useTerminalDimensions()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>("overview")
  const [showHelp, setShowHelp] = useState(false)
  const [savingsScroll, setSavingsScroll] = useState(0)
  const PAGE_SCROLL = 10

  // Load data
  const refresh = () => {
    setLoading(true)
    setError(null)
    loadData()
      .then((d) => { setData(d); setLoading(false) })
      .catch((e) => { setError(String(e)); setLoading(false) })
  }

  useEffect(() => { refresh() }, [])

  // Keyboard navigation
  useKeyboard((key) => {
    if (key.name === "q" || key.name === "escape") {
      renderer.destroy()
      return
    }
    if (key.name === "?") {
      setShowHelp((s) => !s)
      return
    }
    if (key.name === "r") {
      refresh()
      return
    }

    // Tab switching by number
    const num = parseInt(key.name, 10)
    if (num >= 1 && num <= TAB_ORDER.length) {
      setTab(TAB_ORDER[num - 1]!)
      setShowHelp(false)
      setSavingsScroll(0)
      return
    }

    // PgUp/PgDn scrolling on savings tab
    if (key.name === "pagedown" && tab === "savings") {
      setSavingsScroll((s) => s + PAGE_SCROLL)
      return
    }
    if (key.name === "pageup" && tab === "savings") {
      setSavingsScroll((s) => Math.max(0, s - PAGE_SCROLL))
      return
    }

    // Tab/Shift+Tab cycling
    if (key.name === "tab" && !key.shift) {
      setTab((t) => {
        const idx = TAB_ORDER.indexOf(t)
        return TAB_ORDER[(idx + 1) % TAB_ORDER.length]!
      })
      return
    }
    if (key.name === "tab" && key.shift) {
      setTab((t) => {
        const idx = TAB_ORDER.indexOf(t)
        return TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length]!
      })
      return
    }
  })

  if (loading) {
    return (
      <box
        width={width}
        height={height}
        justifyContent="center"
        alignItems="center"
        backgroundColor={theme.bg.base}
      >
        <text>
          <span fg={theme.accent.primary}>{"⠋ "}</span>
          <span fg={theme.fg.default}>{"Loading usage data..."}</span>
        </text>
      </box>
    )
  }

  if (error || !data) {
    return (
      <box
        width={width}
        height={height}
        justifyContent="center"
        alignItems="center"
        backgroundColor={theme.bg.base}
      >
        <text>
          <span fg={theme.status.error}>{"Error: "}{error || "No data"}</span>
        </text>
        <text fg={theme.fg.muted}>{"Press [r] to retry or [q] to quit"}</text>
      </box>
    )
  }

  const contentH = height - 8  // header + tabs + tab spacer + footer

  return (
    <box
      flexDirection="column"
      width={width}
      height={height}
      backgroundColor={theme.bg.base}
      position="relative"
    >
      {/* Header with aggregate stats */}
      <Header aggregate={data.aggregate} generated={data.generated} dataRange={data.dataRange} width={width} />

      {/* Tab bar */}
      <TabBar active={tab} width={width} />
      <box height={1} />

      {/* Tab content */}
      <box flexGrow={1} width={width}>
        {tab === "overview" && (
          <OverviewTab data={data} width={width} height={contentH} />
        )}
        {tab === "providers" && (
          <ProvidersTab data={data} width={width} height={contentH} />
        )}
        {tab === "daily" && (
          <DailyTab data={data} width={width} height={contentH} />
        )}
        {tab === "projects" && (
          <ProjectsTab data={data} width={width} height={contentH} />
        )}
        {tab === "models" && (
          <ModelsTab data={data} width={width} height={contentH} />
        )}
        {tab === "savings" && (
          <SavingsTab data={data} width={width} height={contentH} scrollOffset={savingsScroll} />
        )}
      </box>

      {/* Help overlay */}
      {showHelp && <HelpOverlay width={width} height={height} />}
    </box>
  )
}
