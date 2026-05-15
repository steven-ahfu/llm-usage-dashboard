import React from "react"
import { theme } from "../theme"

export type TabId = "overview" | "providers" | "daily" | "projects" | "models" | "savings"

const TABS: { id: TabId; label: string; key: string }[] = [
  { id: "overview",  label: "Overview",  key: "1" },
  { id: "providers", label: "Providers", key: "2" },
  { id: "daily",     label: "Daily",     key: "3" },
  { id: "projects",  label: "Projects",  key: "4" },
  { id: "models",    label: "Models",    key: "5" },
  { id: "savings",   label: "Savings",   key: "6" },
]

export function TabBar({ active, width }: { active: TabId; width: number }) {
  return (
    <box flexDirection="row" width={width} gap={1}>
      {TABS.map((tab) => {
        const isActive = tab.id === active
        return (
          <text key={tab.id}>
            <span fg={isActive ? theme.accent.primary : theme.fg.muted}>
              {isActive ? "▌" : " "}
            </span>
            <span fg={isActive ? theme.fg.emphasis : theme.fg.muted} bg={isActive ? theme.bg.overlay : undefined}>
              {` [${tab.key}] ${tab.label} `}
            </span>
          </text>
        )
      })}
      <box flexGrow={1} />
      <text fg={theme.fg.muted}>{"[q]uit [?]help"}</text>
    </box>
  )
}

export { TABS }
