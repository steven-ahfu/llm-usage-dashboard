# LLM Usage Dashboard — Setup for Agent

This folder contains a working TUI dashboard for visualizing LLM token usage, costs, and trends
across whatever AI coding tools you have installed. Hand this entire directory to an agent and say:

> "Set this up for my system."

The agent instructions below will guide it through installation and customization.

---

## Agent Instructions

### STEP 0 — Install required skills (do this first, before anything else)

Run these commands to install TUI-related skills that will help with implementation:

```bash
npx skills add https://github.com/msmps/opentui-skill --skill opentui -y -g
npx skills add https://github.com/mikeyobrien/ralph-orchestrator --skill tui-validate -y -g
npx skills add https://github.com/hyperb1iss/hyperskills --skill tui-design -y -g
```

---

### STEP 1 — Discover which LLM tools are installed

Check the user's system for every LLM tool that might have usage data. Look for:

- `~/.claude/stats-cache.json` or `~/.claude/projects/` → Claude Code
- `~/.codex/*.sqlite` → OpenAI Codex CLI
- `~/.local/share/opencode/opencode.db` → OpenCode / oh-my-opencode
- `~/.config/gh/` or VS Code extensions → GitHub Copilot
- Any installed CLI tools: `which aider`, `which continue`, `which cody`, `which cursor`
- Shell history or dotfiles for LLM-related env vars
- Check for API keys in `~/.agents/.env`, `~/.config/**`, `~/.bashrc`, `~/.zshrc`, `~/.profile`:
  - `ANTHROPIC_API_KEY` / `CLAUDE_API_KEY`
  - `OPENAI_API_KEY`
  - `GEMINI_API_KEY` / `GOOGLE_API_KEY`
  - `GITHUB_TOKEN` (Copilot)
  - Any other `*_API_KEY` patterns

**After this discovery step, ask the user:**

> "I found the following LLM tools on your system: [list what you found].
> Are there any other tools or providers I should track that aren't listed?
> For example: Cursor, Aider, Continue, Cody, Copilot, Perplexity, or any API keys I might have missed?"

Wait for their answer before proceeding. Add any providers they mention.

Also ask:

> "Do you want me to install or measure token-saving tools? If yes, which ones should I set up?"

If the user says yes, install or configure the requested token-saving tools, add collectors for their usage metrics, and make sure the Savings tab shows their impact. If no tool-specific data exists yet, add a placeholder collector that returns empty data without crashing.

---

### STEP 2 — Configure subscription costs

Ask the user what plans they're on for each tool you found. Example:

> "What subscription plan are you on for each tool? This lets the dashboard calculate your value ratio (API cost vs what you pay).
> For example: Claude Pro ($20/mo), Claude Max ($200/mo), OpenAI Plus ($20/mo), free tiers, etc.
> If you're not sure, just say 'free' or 'unknown' and we can update it later."

Update `SUBSCRIPTION_INFO` in `scripts/collect_usage.py` with their answers.

---

### STEP 3 — Add collectors for any missing providers

The included `scripts/collect_usage.py` already handles:
- **Claude Code** — reads `~/.claude/stats-cache.json` + scans JSONL session files
- **Codex (OpenAI)** — reads `~/.codex/state_5.sqlite`
- **OpenCode** — reads `~/.local/share/opencode/opencode.db`

For any additional tools the user has, add a new collector function following this pattern:

```python
def collect_<toolname>() -> dict[str, Any]:
    """Collect usage from <toolname>."""
    # 1. Find where the tool stores its data (DB, JSON, logs)
    # 2. Extract: totalTokens, totalCostUSD, totalSessions, daily[], models[], projects[]
    # 3. Return _empty_provider("<toolname>") if data source not found
    ...
```

Then add it to `main()` and include it in the `providers` list passed to `aggregate()`.

**Important constraints for the collector:**
- Python 3.8+, standard library only (no pip installs): `sqlite3`, `json`, `pathlib`, `collections`
- Never crash — wrap all IO in try/except and return empty data on failure
- Use `Path.home()` for cross-platform home directory resolution
- Handle millisecond vs second timestamps (SQLite often stores ms)
- For SQLite sources, inspect the schema before writing queries: `SELECT name FROM sqlite_master WHERE type='table'`

---

### STEP 4 — Customize the TUI for detected providers

The included dashboard (`dashboard/src/`) is built with `@opentui/core` + `@opentui/react` (Bun).

If the user has providers beyond the built-in collectors, you'll need to:

1. Add a color entry in `dashboard/src/theme.ts` under `provider`:
   ```ts
   yourTool: "#hexcolor",  // pick a distinct color
   ```

2. The tabs and most components are data-driven — they'll automatically pick up new providers
   from the JSON output. The main thing that needs updating is the legend in `OverviewTab.tsx`
   (already dynamic) and any hardcoded provider name checks in `AppBreakout`.

3. For the Savings tab: the ROI calculation (`computeRoi`) is Claude-specific — only show it
   if Claude data is present. For other providers, the `ProviderSavingsSection` shows cost
   breakdowns generically.

---

### STEP 5 — Test the data collector

```bash
uv run python scripts/collect_usage.py | uv run python -m json.tool | head -100
```

Verify:
- At least one provider has `totalTokens > 0`
- `dailyChart` has 14 entries
- `providers` array contains entries for tools the user has installed

If a provider shows zeros when data should exist, debug that collector before launching the TUI.

---

### STEP 6 — Launch

```bash
bash scripts/launch.sh
```

This installs Bun dependencies (first run only) and starts the TUI.

**Keyboard shortcuts:**
| Key | Action |
|-----|--------|
| `1`–`6` | Switch tabs |
| `Tab` / `Shift+Tab` | Cycle tabs |
| `r` | Refresh data |
| `?` | Toggle help |
| `q` / `Esc` | Quit |

---

## Configuration

### Subscription costs

Edit `SUBSCRIPTION_INFO` at the top of `scripts/collect_usage.py` to set your actual plan costs.
This is what drives the **Value Ratio** stat in the header.

---

## Requirements

- Python 3.8+ (`uv` recommended for Python commands; standard library only for the collector)
- Bun (for the TUI — https://bun.sh)
- SQLite3 (bundled with Python)

---

## File structure

```
usage_metrics/
├── SETUP.md                    ← you are here
├── scripts/
│   ├── collect_usage.py        ← data collector (edit this)
│   └── launch.sh               ← entry point
└── dashboard/
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.tsx            ← entry point
        ├── App.tsx              ← tab routing + keyboard
        ├── data.ts              ← types + data loader
        ├── theme.ts             ← colors (edit for new providers)
        ├── format.ts            ← number/string utils
        └── components/
            ├── Header.tsx
            ├── TabBar.tsx
            ├── HelpOverlay.tsx
            ├── OverviewTab.tsx
            ├── ProvidersTab.tsx
            ├── DailyTab.tsx
            ├── ProjectsTab.tsx
            ├── ModelsTab.tsx
            └── SavingsTab.tsx
```
