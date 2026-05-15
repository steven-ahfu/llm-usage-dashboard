export interface ModelInfo {
  model: string
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  totalTokens: number
  costUSD: number
}

export interface DailyEntry {
  date: string
  tokens: number
  sessions: number
  messages: number
  toolCalls?: number
}

export interface ProjectEntry {
  project: string
  tokens?: number
  sessions?: number
  sizeBytes?: number
}

export interface AppBreakoutEntry {
  app: string
  tokens: number
  sessions: number
}

export interface SubscriptionInfo {
  monthlyCost: number
  plan: string
  refreshCycle: string
  notes: string
  dailyAllowance?: number
}

export interface AvailabilityInfo {
  available: boolean
  plan: string
  refreshes: string
  notes: string
  dailyBudget?: number
  todaySpent?: number
  todayRemaining?: number
}

export interface ProviderData {
  provider: string
  displayName: string
  totalTokens: number
  totalCostUSD: number
  totalSessions: number
  totalMessages: number
  models: ModelInfo[]
  daily: DailyEntry[]
  projects: ProjectEntry[]
  firstSession: string
  hourCounts?: Record<string, number>
  appBreakout?: AppBreakoutEntry[]
}

export interface AggregateData {
  totalTokens: number
  totalCostUSD: number
  totalSessions: number
  totalMessages: number
  totalMonthlySub: number
  valueRatio: number
}

export interface CacheSavingsModel {
  model: string
  cacheReadTokens: number
  cacheWriteTokens: number
  savedCostUSD: number
  hitRate: number
}

export interface CacheSavings {
  totalCacheReadTokens: number
  totalCacheWriteTokens: number
  savedCostUSD: number
  models: CacheSavingsModel[]
}

export interface ProjectCacheSavingsEntry {
  project: string
  savedCostUSD: number
  hitRate: number
  cacheReadTokens: number
  cacheWriteTokens: number
  outputTokens?: number
  outputValueUSD?: number
}

export interface Last24hData {
  tokens: number
  sessions: number
  messages: number
  costUSD: number
  providerTokens: Record<string, number>
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface DashboardData {
  generated: string
  dataRange?: { from: string; to: string }
  aggregate: AggregateData
  dailyChart: DailyEntry[]
  providerDailyChart: Record<string, { date: string; tokens: number }[]>
  last14Days: string[]
  providers: ProviderData[]
  subscriptions: Record<string, SubscriptionInfo>
  availability: Record<string, AvailabilityInfo>
  appBreakout: AppBreakoutEntry[]
  cacheSavings?: CacheSavings
  projectCacheSavings?: ProjectCacheSavingsEntry[]
  last24h?: Last24hData
}

export async function loadData(): Promise<DashboardData> {
  const dataPathOverride = Bun.env.LLM_DASHBOARD_DATA
  if (dataPathOverride) {
    return normalizeDashboardData(JSON.parse(await Bun.file(dataPathOverride).text()))
  }

  const scriptPath = new URL("../../scripts/collect_usage.py", import.meta.url).pathname
  const text = await runCollector(scriptPath)
  return normalizeDashboardData(JSON.parse(text))
}

async function runCollector(scriptPath: string): Promise<string> {
  const uvResult = await runCommand(["uv", "run", "python", scriptPath])
  if (uvResult.ok) {
    return uvResult.stdout
  }

  const pythonResult = await runCommand(["python", scriptPath])
  if (pythonResult.ok) {
    return pythonResult.stdout
  }

  throw new Error(uvResult.stderr || pythonResult.stderr || "Collector failed")
}

async function runCommand(cmd: string[]): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const proc = Bun.spawn(cmd, {
      stdout: "pipe",
      stderr: "pipe",
    })
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    return { ok: exitCode === 0, stdout, stderr }
  } catch (error) {
    return { ok: false, stdout: "", stderr: error instanceof Error ? error.message : String(error) }
  }
}

function normalizeDashboardData(data: DashboardData): DashboardData {
  const providers = data.providers.map((provider) => ({
    ...provider,
    daily: mergeDailyEntries(provider.daily),
  }))

  const providerDailyChart = Object.fromEntries(
    Object.entries(data.providerDailyChart ?? {}).map(([provider, entries]) => [
      provider,
      mergeProviderDailyEntries(entries),
    ]),
  )

  const providerDailyEntries = providers.flatMap((provider) => provider.daily)
  const dailyChart = mergeDailyEntries(providerDailyEntries.length > 0 ? providerDailyEntries : data.dailyChart)

  return {
    ...data,
    dailyChart,
    providerDailyChart,
    last14Days: [...new Set(dailyChart.map((day) => day.date))].slice(-14),
    providers,
  }
}

function mergeDailyEntries(entries: DailyEntry[]): DailyEntry[] {
  const byDate = new Map<string, DailyEntry>()
  for (const entry of entries) {
    const existing = byDate.get(entry.date)
    if (!existing) {
      byDate.set(entry.date, { ...entry })
      continue
    }
    existing.tokens += entry.tokens || 0
    existing.sessions += entry.sessions || 0
    existing.messages += entry.messages || 0
    existing.toolCalls = (existing.toolCalls || 0) + (entry.toolCalls || 0)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14)
}

function mergeProviderDailyEntries(entries: { date: string; tokens: number }[]): { date: string; tokens: number }[] {
  const byDate = new Map<string, { date: string; tokens: number }>()
  for (const entry of entries) {
    const existing = byDate.get(entry.date)
    if (existing) {
      existing.tokens += entry.tokens || 0
    } else {
      byDate.set(entry.date, { ...entry })
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14)
}
