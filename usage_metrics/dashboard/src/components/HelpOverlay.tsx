import React from "react"
import { theme } from "../theme"

export function HelpOverlay({ width, height }: { width: number; height: number }) {
  const shortcuts = [
    { keys: "1-6",   action: "Switch tabs" },
    { keys: "Tab",   action: "Next tab" },
    { keys: "S-Tab", action: "Previous tab" },
    { keys: "PgDn",  action: "Scroll down (Savings tab)" },
    { keys: "PgUp",  action: "Scroll up (Savings tab)" },
    { keys: "r",     action: "Refresh data" },
    { keys: "?",     action: "Toggle help" },
    { keys: "q/Esc", action: "Quit" },
  ]

  const overlayW = 44
  const overlayH = shortcuts.length + 6
  const x = Math.floor((width - overlayW) / 2)
  const y = Math.floor((height - overlayH) / 2)

  return (
    <box
      position="absolute" left={x} top={y} width={overlayW} height={overlayH}
      border borderStyle="rounded" borderColor={theme.accent.primary}
      backgroundColor={theme.bg.overlay} flexDirection="column"
      paddingX={2} paddingY={1} zIndex={10}
    >
      <text><span fg={theme.accent.primary}><strong>{"Keyboard Shortcuts"}</strong></span></text>
      <text fg={theme.border.default}>{"─".repeat(overlayW - 6)}</text>
      {shortcuts.map(({ keys, action }) => (
        <box key={keys} flexDirection="row">
          <text width={12}><span fg={theme.status.info}>{keys}</span></text>
          <text fg={theme.fg.default}>{action}</text>
        </box>
      ))}
      <text fg={theme.border.default}>{"─".repeat(overlayW - 6)}</text>
      <text fg={theme.fg.muted}>{"Press ? to close"}</text>
    </box>
  )
}
