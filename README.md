# LLM Usage Dashboard

Terminal dashboard that visualizes token usage, ai provider costs, sessions, across all your projects and looks pretty cool too. 

Python script that walks `~/.claude/`, `~/.codex/`, etc., dumps unified JSON, and hands it to a Bun/OpenTUI dashboard.

![Overview tab](assets/overview.png)
![Daily tab](assets/daily.png)

## Included Metric Breakouts

| `1` Overview | Totals, top providers, 14-day spark, message + session counts |
| `2` Providers | Per-tool token/cost/session breakdown |
| `3` Daily | Daily and day over day recent usage trends |
| `4` Projects | Which repos burned the most tokens |
| `5` Models | Cost and token share per model |
| `6` Savings | Tracks and compares effectiveness of token savings techniques |

## Quick Setup

The cleanest path is to hand `usage_metrics/` to an agent and paste:

> Set this up for my system. Follow `usage_metrics/SETUP.md`.

Setup is interactive: the agent asks you questions to confirm which providers you use, what subscription plans you're on, and any extra tools or token-saving setups it should track. Manual setup works too — read `SETUP.md` top-to-bottom.

Once setup, you can view the current snapshot of your dashboards

```bash
cd path/to/usage_metrics
bash ./scripts/launch.sh              
```


## Requirements

- Python 3.8+ (stdlib only; `uv` recommended for running)
- [Bun](https://bun.sh)
- A truecolor terminal
