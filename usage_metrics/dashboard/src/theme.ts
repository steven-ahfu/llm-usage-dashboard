export const theme = {
  bg: {
    base: "#0d1117",
    surface: "#161b22",
    overlay: "#21262d",
    selection: "#1f6feb33",
  },
  fg: {
    default: "#c9d1d9",
    muted: "#8b949e",
    emphasis: "#f0f6fc",
  },
  accent: {
    primary: "#58a6ff",
    secondary: "#bc8cff",
    tertiary: "#3fb950",
  },
  provider: {
    claude: "#d2a8ff",
    codex: "#79c0ff",
    gemini: "#ffa657",
    aurora: "#d2a8ff",
    forge: "#79c0ff",
    nebula: "#56d364",
  },
  status: {
    error: "#f85149",
    warning: "#d29922",
    success: "#3fb950",
    info: "#58a6ff",
  },
  chart: {
    bar1: "#58a6ff",
    bar2: "#bc8cff",
    bar3: "#3fb950",
    bar4: "#ffa657",
    dimBar: "#30363d",
  },
  border: {
    default: "#30363d",
    focus: "#58a6ff",
  },
} as const
