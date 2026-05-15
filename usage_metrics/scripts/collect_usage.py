#!/usr/bin/env python3
"""
Unified LLM usage data collector.

Reads from whatever LLM tools are installed on your system:
  - Claude Code: ~/.claude/stats-cache.json + ~/.claude/projects/**/*.jsonl
  - Codex (OpenAI): ~/.codex/state_5.sqlite
  - OpenCode (oh-my-opencode): ~/.local/share/opencode/opencode.db

Outputs unified JSON to stdout for the TUI dashboard.
"""

from __future__ import annotations

import json
import os
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime, date, timedelta
from pathlib import Path
from typing import Any


def _load_dotenv() -> None:
    """Best-effort load of ~/.llm-dashboard.env into os.environ (no overwrite)."""
    for env_path in [
        Path.home() / ".llm-dashboard.env",
        Path.home() / ".agents" / ".env",
    ]:
        if not env_path.exists():
            continue
        try:
            for raw in env_path.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, val = line.partition("=")
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
        except Exception:
            pass


_load_dotenv()


# ── Pricing tables (per 1M tokens) ──────────────────────────────────────────

CLAUDE_PRICING = {
    "claude-opus-4-7":             {"input": 15.00, "output": 75.00, "cache_read": 1.50, "cache_write": 18.75},
    "claude-opus-4-6":             {"input": 15.00, "output": 75.00, "cache_read": 1.50, "cache_write": 18.75},
    "claude-sonnet-4-6":           {"input":  3.00, "output": 15.00, "cache_read": 0.30, "cache_write":  3.75},
    "claude-sonnet-4-5-20250929":  {"input":  3.00, "output": 15.00, "cache_read": 0.30, "cache_write":  3.75},
    "claude-sonnet-4-20250514":    {"input":  3.00, "output": 15.00, "cache_read": 0.30, "cache_write":  3.75},
    "claude-haiku-4-5-20251001":   {"input":  0.80, "output":  4.00, "cache_read": 0.08, "cache_write":  1.00},
}
DEFAULT_CLAUDE_PRICING = {"input": 3.00, "output": 15.00, "cache_read": 0.30, "cache_write": 3.75}

CODEX_PRICING = {
    "default": {"input": 2.50, "output": 10.00},
}

GEMINI_PRICING = {
    "gemini-3-flash-preview":   {"input": 0.10, "output": 0.40},
    "gemini-flash-latest":      {"input": 0.10, "output": 0.40},
    "gemini-flash-lite-latest": {"input": 0.02, "output": 0.10},
    "gemini-3-pro-low":         {"input": 1.25, "output": 5.00},
    "gemini-3-pro-high":        {"input": 1.25, "output": 5.00},
    "default":                  {"input": 0.10, "output": 0.40},
}

# ── Subscription costs (monthly) — edit these to match your plans ──────────

SUBSCRIPTION_INFO: dict[str, dict] = {
    "claude": {
        "monthlyCost": 0.00,   # Set to your plan cost, e.g. 20.00 (Pro) or 200.00 (Max)
        "plan": "Unknown",     # e.g. "Pro ($20)" or "Max ($200)"
        "refreshCycle": "monthly",
        "refreshDay": 1,
        "notes": "Update SUBSCRIPTION_INFO in collect_usage.py with your plan details",
    },
    "codex": {
        "monthlyCost": 0.00,
        "plan": "Unknown",
        "refreshCycle": "monthly",
        "refreshDay": 1,
        "notes": "Update with your OpenAI plan",
    },
    "gemini": {
        "monthlyCost": 0.00,
        "plan": "Free",
        "refreshCycle": "daily",
        "refreshDay": 0,
        "notes": "Google AI free tier",
    },
}


def _per_m(count: int | float, rate: float) -> float:
    return (count / 1_000_000) * rate


# ── Claude Code collector ────────────────────────────────────────────────────

def _scan_claude_raw_sessions(after_date: str) -> dict[str, Any]:
    """Scan raw JSONL session files for days after the stats-cache cutoff."""
    projects_dir = Path.home() / ".claude" / "projects"
    if not projects_dir.exists():
        return {"daily": {}, "model_usage": {}, "session_count": 0, "message_count": 0}

    cutoff = datetime.fromisoformat(after_date + "T23:59:59")
    daily: dict[str, dict] = defaultdict(lambda: {
        "tokens": 0, "messages": 0, "sessions": 0, "toolCalls": 0,
        "tokensByModel": defaultdict(int),
    })
    model_usage: dict[str, dict] = defaultdict(lambda: {
        "inputTokens": 0, "outputTokens": 0,
        "cacheReadInputTokens": 0, "cacheCreationInputTokens": 0,
    })
    total_sessions = 0
    total_messages = 0
    seen_sessions: set[str] = set()

    for jsonl_file in projects_dir.rglob("*.jsonl"):
        try:
            mtime = datetime.fromtimestamp(jsonl_file.stat().st_mtime)
            if mtime <= cutoff:
                continue
        except OSError:
            continue

        session_id = jsonl_file.stem
        session_counted = False
        try:
            with open(jsonl_file, encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = json.loads(line)
                    except json.JSONDecodeError:
                        continue

                    ts_str = entry.get("timestamp")
                    if not ts_str:
                        continue
                    try:
                        ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
                        day_str = ts.strftime("%Y-%m-%d")
                    except (ValueError, AttributeError):
                        continue

                    if day_str <= after_date:
                        continue

                    session_day_key = f"{session_id}:{day_str}"
                    if session_day_key not in seen_sessions:
                        seen_sessions.add(session_day_key)
                        daily[day_str]["sessions"] += 1
                        if not session_counted:
                            total_sessions += 1
                            session_counted = True

                    entry_type = entry.get("type", "")
                    if entry_type == "assistant":
                        total_messages += 1
                        daily[day_str]["messages"] += 1
                        msg = entry.get("message", {})
                        model = msg.get("model", entry.get("model", ""))
                        usage = msg.get("usage", {})
                        if usage:
                            inp = usage.get("input_tokens", 0)
                            out = usage.get("output_tokens", 0)
                            cr = usage.get("cache_read_input_tokens", 0)
                            cw = usage.get("cache_creation_input_tokens", 0)
                            tok_total = inp + out + cr + cw
                            daily[day_str]["tokens"] += tok_total
                            if model:
                                daily[day_str]["tokensByModel"][model] += tok_total
                                model_usage[model]["inputTokens"] += inp
                                model_usage[model]["outputTokens"] += out
                                model_usage[model]["cacheReadInputTokens"] += cr
                                model_usage[model]["cacheCreationInputTokens"] += cw
                        for block in msg.get("content", []):
                            if isinstance(block, dict) and block.get("type") == "tool_use":
                                daily[day_str]["toolCalls"] += 1
                    elif entry_type == "user":
                        total_messages += 1
                        daily[day_str]["messages"] += 1
        except OSError:
            continue

    return {
        "daily": dict(daily),
        "model_usage": dict(model_usage),
        "session_count": total_sessions,
        "message_count": total_messages,
    }


def collect_claude() -> dict[str, Any]:
    stats_path = Path.home() / ".claude" / "stats-cache.json"
    if not stats_path.exists():
        return _empty_provider("claude")

    with open(stats_path, encoding="utf-8") as f:
        data = json.load(f)

    model_usage = data.get("modelUsage", {})
    daily_activity = data.get("dailyActivity", [])
    daily_model_tokens = data.get("dailyModelTokens", [])

    models = []
    total_tokens = 0
    total_cost = 0.0
    for model_id, usage in model_usage.items():
        inp = usage.get("inputTokens", 0)
        out = usage.get("outputTokens", 0)
        cache_read = usage.get("cacheReadInputTokens", 0)
        cache_write = usage.get("cacheCreationInputTokens", 0)
        tokens = inp + out + cache_read + cache_write

        pricing = CLAUDE_PRICING.get(model_id, DEFAULT_CLAUDE_PRICING)
        cost = (
            _per_m(inp, pricing["input"])
            + _per_m(out, pricing["output"])
            + _per_m(cache_read, pricing["cache_read"])
            + _per_m(cache_write, pricing["cache_write"])
        )
        total_tokens += tokens
        total_cost += cost
        models.append({
            "model": model_id,
            "inputTokens": inp,
            "outputTokens": out,
            "cacheReadTokens": cache_read,
            "cacheWriteTokens": cache_write,
            "totalTokens": tokens,
            "costUSD": round(cost, 2),
        })

    models.sort(key=lambda m: m["costUSD"], reverse=True)

    daily = []
    token_by_day = {d["date"]: d.get("tokensByModel", {}) for d in daily_model_tokens}
    for day_entry in daily_activity:
        dt = day_entry["date"]
        day_tokens = token_by_day.get(dt, {})
        day_total = sum(day_tokens.values())
        daily.append({
            "date": dt,
            "tokens": day_total,
            "messages": day_entry.get("messageCount", 0),
            "sessions": day_entry.get("sessionCount", 0),
            "toolCalls": day_entry.get("toolCallCount", 0),
        })

    cache_cutoff = data.get("lastComputedDate", "")
    extra_sessions = 0
    extra_messages = 0
    if cache_cutoff:
        raw = _scan_claude_raw_sessions(cache_cutoff)
        extra_sessions = raw["session_count"]
        extra_messages = raw["message_count"]
        for day_str, day_data in sorted(raw["daily"].items()):
            daily.append({
                "date": day_str,
                "tokens": day_data["tokens"],
                "messages": day_data["messages"],
                "sessions": day_data["sessions"],
                "toolCalls": day_data["toolCalls"],
            })
        models_map = {m["model"]: m for m in models}
        for model_id, mu in raw["model_usage"].items():
            inp = mu["inputTokens"]
            out = mu["outputTokens"]
            cr = mu["cacheReadInputTokens"]
            cw = mu["cacheCreationInputTokens"]
            tokens = inp + out + cr + cw
            pricing = CLAUDE_PRICING.get(model_id, DEFAULT_CLAUDE_PRICING)
            cost = (
                _per_m(inp, pricing["input"])
                + _per_m(out, pricing["output"])
                + _per_m(cr, pricing["cache_read"])
                + _per_m(cw, pricing["cache_write"])
            )
            if model_id in models_map:
                m = models_map[model_id]
                m["inputTokens"] += inp
                m["outputTokens"] += out
                m["cacheReadTokens"] += cr
                m["cacheWriteTokens"] += cw
                m["totalTokens"] += tokens
                m["costUSD"] = round(m["costUSD"] + cost, 2)
            else:
                models_map[model_id] = {
                    "model": model_id, "inputTokens": inp, "outputTokens": out,
                    "cacheReadTokens": cr, "cacheWriteTokens": cw,
                    "totalTokens": tokens, "costUSD": round(cost, 2),
                }
            total_tokens += tokens
            total_cost += cost
        models = sorted(models_map.values(), key=lambda m: m["costUSD"], reverse=True)

    projects = _collect_claude_projects()

    return {
        "provider": "claude",
        "displayName": "Claude Code",
        "totalTokens": total_tokens,
        "totalCostUSD": round(total_cost, 2),
        "totalSessions": data.get("totalSessions", 0) + extra_sessions,
        "totalMessages": data.get("totalMessages", 0) + extra_messages,
        "models": models,
        "daily": daily,
        "projects": projects,
        "firstSession": data.get("firstSessionDate", ""),
        "hourCounts": data.get("hourCounts", {}),
        "appBreakout": [
            {"app": "Claude Code CLI", "tokens": total_tokens, "sessions": data.get("totalSessions", 0) + extra_sessions},
        ],
    }


def _decode_claude_project_dir(encoded: str) -> str:
    """Decode Claude's encoded project directory name to the real last folder name."""
    s = encoded.lstrip("-")
    s = s.replace("--", "\x00")
    segments = s.split("-")
    segments = [seg.replace("\x00", ".") for seg in segments]

    current = Path("/")
    remaining = list(segments)
    while remaining:
        best = None
        for end in range(len(remaining), 0, -1):
            for joiner in (" ", "-"):
                candidate = joiner.join(remaining[:end])
                if (current / candidate).exists():
                    best = (candidate, end)
                    break
            if best:
                break
        if best:
            current = current / best[0]
            remaining = remaining[best[1]:]
        else:
            current = current / "-".join(remaining)
            break
    return current.name


def _collect_claude_projects() -> list[dict]:
    """Estimate project usage from Claude project directories."""
    project_dirs_to_scan = [Path.home() / ".claude" / "projects"]

    project_sizes: dict[str, int] = {}
    for projects_dir in project_dirs_to_scan:
        if not projects_dir.exists():
            continue
        for project_dir in projects_dir.iterdir():
            if not project_dir.is_dir():
                continue
            encoded = project_dir.name
            if "--claude-worktrees-" in encoded:
                continue
            name = _decode_claude_project_dir(encoded)
            if not name or name.startswith("."):
                continue
            total = sum(f.stat().st_size for f in project_dir.glob("*.jsonl") if f.is_file())
            if total > 0:
                project_sizes[name] = project_sizes.get(name, 0) + total

    return [
        {"project": name, "sizeBytes": size}
        for name, size in sorted(project_sizes.items(), key=lambda x: x[1], reverse=True)
    ][:15]


def _collect_project_cache_savings() -> list[dict]:
    """Per-project cache savings from Claude session files."""
    stats_path = Path.home() / ".claude" / "stats-cache.json"
    cutoff = "2024-01-01"
    if stats_path.exists():
        try:
            with open(stats_path) as f:
                cutoff = json.load(f).get("firstSessionDate", cutoff)[:10]
        except Exception:
            pass

    project_dirs_to_scan = [Path.home() / ".claude" / "projects"]

    project_data: dict[str, dict] = defaultdict(lambda: {"cr": 0, "cw": 0, "inp": 0, "out": 0})

    for base in project_dirs_to_scan:
        if not base.exists():
            continue
        for proj_dir in base.iterdir():
            if not proj_dir.is_dir():
                continue
            enc = proj_dir.name
            parent_enc = enc.split("--claude-worktrees-")[0] if "--claude-worktrees-" in enc else enc

            name = _decode_claude_project_dir(parent_enc)

            if not name or name.startswith("."):
                continue

            for f in proj_dir.glob("*.jsonl"):
                try:
                    with open(f, encoding="utf-8", errors="replace") as fh:
                        for line in fh:
                            line = line.strip()
                            if not line:
                                continue
                            try:
                                e = json.loads(line)
                            except json.JSONDecodeError:
                                continue
                            if e.get("timestamp", "")[:10] < cutoff:
                                continue
                            if e.get("type") == "assistant":
                                u = e.get("message", {}).get("usage", {})
                                if u:
                                    project_data[name]["cr"] += u.get("cache_read_input_tokens", 0)
                                    project_data[name]["cw"] += u.get("cache_creation_input_tokens", 0)
                                    project_data[name]["inp"] += u.get("input_tokens", 0)
                                    project_data[name]["out"] += u.get("output_tokens", 0)
                except OSError:
                    continue

    sonnet_p = CLAUDE_PRICING.get("claude-sonnet-4-6", DEFAULT_CLAUDE_PRICING)
    sonnet_out_rate = sonnet_p.get("output", 15.0)

    results = []
    for name, d in project_data.items():
        cr, cw, inp, out = d["cr"], d["cw"], d["inp"], d["out"]
        if cr == 0 and cw == 0 and out == 0:
            continue
        saved = _per_m(cr, sonnet_p["input"] - sonnet_p["cache_read"])
        total_in = inp + cr + cw
        hit_rate = (cr / total_in * 100) if total_in > 0 else 0.0
        output_value = _per_m(out, sonnet_out_rate)
        results.append({
            "project": name,
            "cacheReadTokens": cr,
            "cacheWriteTokens": cw,
            "savedCostUSD": round(saved, 2),
            "hitRate": round(hit_rate, 1),
            "outputTokens": out,
            "outputValueUSD": round(output_value, 4),
        })

    results.sort(key=lambda x: x["outputValueUSD"], reverse=True)
    return results[:15]


# ── Codex collector ──────────────────────────────────────────────────────────

def collect_codex() -> dict[str, Any]:
    db_paths = [Path.home() / ".codex" / "state_5.sqlite"]

    existing = [p for p in db_paths if p.exists()]
    if not existing:
        return _empty_provider("codex")

    all_rows = []
    for db_path in existing:
        try:
            conn = sqlite3.connect(str(db_path))
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT id, created_at, tokens_used, cwd, title, model_provider, source FROM threads"
            ).fetchall()
            all_rows.extend(rows)
            conn.close()
        except Exception:
            continue

    if not all_rows:
        return _empty_provider("codex")

    total_tokens = 0
    total_sessions = len(all_rows)
    daily_map: dict[str, dict] = defaultdict(lambda: {"tokens": 0, "sessions": 0})
    project_map: dict[str, dict] = defaultdict(lambda: {"tokens": 0, "sessions": 0})
    app_map: dict[str, dict] = defaultdict(lambda: {"tokens": 0, "sessions": 0})

    for row in all_rows:
        tokens = row["tokens_used"] or 0
        total_tokens += tokens
        ts = row["created_at"]
        try:
            dt = datetime.fromtimestamp(ts)
            day_str = dt.strftime("%Y-%m-%d")
            daily_map[day_str]["tokens"] += tokens
            daily_map[day_str]["sessions"] += 1
        except (OSError, ValueError):
            pass
        cwd = row["cwd"] or "unknown"
        cwd = cwd.replace("\\\\?\\", "").replace("\\\\?\\UNC\\", "//").replace("\\", "/")
        parts = cwd.rstrip("/").split("/")
        project_name = parts[-1] if parts else cwd
        project_map[project_name]["tokens"] += tokens
        project_map[project_name]["sessions"] += 1
        source = row["source"] or "cli"
        if source.startswith("{"):
            source = "subagent"
        app_label = {
            "cli": "Codex CLI",
            "vscode": "Codex VSCode",
            "exec": "Codex Exec",
            "mcp": "Codex MCP",
            "subagent": "Codex Subagent",
        }.get(source, f"Codex ({source})")
        app_map[app_label]["tokens"] += tokens
        app_map[app_label]["sessions"] += 1

    cost_per_m = CODEX_PRICING["default"]
    est_cost = _per_m(total_tokens * 0.7, cost_per_m["input"]) + _per_m(total_tokens * 0.3, cost_per_m["output"])

    return {
        "provider": "codex",
        "displayName": "Codex (OpenAI)",
        "totalTokens": total_tokens,
        "totalCostUSD": round(est_cost, 2),
        "totalSessions": total_sessions,
        "totalMessages": 0,
        "models": [{"model": "codex", "totalTokens": total_tokens, "costUSD": round(est_cost, 2)}],
        "daily": [
            {"date": d, "tokens": v["tokens"], "sessions": v["sessions"], "messages": 0, "toolCalls": 0}
            for d, v in sorted(daily_map.items())
        ],
        "projects": sorted(
            [{"project": k, "tokens": v["tokens"], "sessions": v["sessions"]} for k, v in project_map.items()],
            key=lambda x: x["tokens"], reverse=True
        )[:15],
        "firstSession": "",
        "hourCounts": {},
        "appBreakout": sorted(
            [{"app": k, "tokens": v["tokens"], "sessions": v["sessions"]} for k, v in app_map.items()],
            key=lambda x: x["tokens"], reverse=True
        ),
    }


# ── OpenCode collector ────────────────────────────────────────────────────────

def collect_opencode() -> dict[str, dict[str, Any]]:
    """Collect usage from oh-my-opencode's SQLite database."""
    db_path = Path.home() / ".local" / "share" / "opencode" / "opencode.db"
    if not db_path.exists():
        return {}

    try:
        conn = sqlite3.connect(str(db_path))
        conn.row_factory = sqlite3.Row
    except Exception:
        return {}

    result: dict[str, dict[str, Any]] = {}

    try:
        rows = conn.execute("""
            WITH session_models AS (
                SELECT DISTINCT session_id,
                    json_extract(data, '$.model.providerID') as provider,
                    json_extract(data, '$.model.modelID') as model
                FROM message
                WHERE json_extract(data, '$.role') = 'user'
                  AND json_extract(data, '$.model.providerID') IS NOT NULL
            ),
            session_costs AS (
                SELECT m.session_id,
                    s.time_created,
                    s.directory,
                    SUM(COALESCE(json_extract(m.data, '$.cost'), 0)) as total_cost,
                    SUM(COALESCE(json_extract(m.data, '$.tokens.total'), 0)) as total_tokens,
                    SUM(COALESCE(json_extract(m.data, '$.tokens.input'), 0)) as input_tokens,
                    SUM(COALESCE(json_extract(m.data, '$.tokens.output'), 0)) as output_tokens,
                    SUM(COALESCE(json_extract(m.data, '$.tokens.cache.read'), 0)) as cache_read,
                    SUM(COALESCE(json_extract(m.data, '$.tokens.cache.write'), 0)) as cache_write,
                    count(*) as assistant_msgs
                FROM message m
                JOIN session s ON s.id = m.session_id
                WHERE json_extract(m.data, '$.role') = 'assistant'
                GROUP BY m.session_id
            )
            SELECT
                sm.provider, sm.model, sm.session_id,
                sc.time_created, sc.directory,
                sc.total_cost, sc.total_tokens,
                sc.input_tokens, sc.output_tokens,
                sc.cache_read, sc.cache_write,
                sc.assistant_msgs
            FROM session_models sm
            LEFT JOIN session_costs sc ON sc.session_id = sm.session_id
        """).fetchall()
        conn.close()
    except Exception:
        conn.close()
        return {}

    provider_data: dict[str, dict] = defaultdict(lambda: {
        "totalTokens": 0, "totalCostUSD": 0.0, "totalSessions": 0, "totalMessages": 0,
        "models": defaultdict(lambda: {"totalTokens": 0, "costUSD": 0.0, "inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0, "cacheWriteTokens": 0}),
        "daily": defaultdict(lambda: {"tokens": 0, "sessions": 0, "messages": 0}),
        "projects": defaultdict(lambda: {"tokens": 0, "sessions": 0}),
    })

    for row in rows:
        prov = row["provider"] or "unknown"
        model = row["model"] or "unknown"
        tokens = row["total_tokens"] or 0
        cost = row["total_cost"] or 0.0
        inp = row["input_tokens"] or 0
        out = row["output_tokens"] or 0
        cr = row["cache_read"] or 0
        cw = row["cache_write"] or 0
        msgs = row["assistant_msgs"] or 0

        pd = provider_data[prov]
        pd["totalTokens"] += tokens
        pd["totalCostUSD"] += cost
        pd["totalSessions"] += 1
        pd["totalMessages"] += msgs

        md = pd["models"][model]
        md["totalTokens"] += tokens
        md["costUSD"] += cost
        md["inputTokens"] += inp
        md["outputTokens"] += out
        md["cacheReadTokens"] += cr
        md["cacheWriteTokens"] += cw

        ts = row["time_created"]
        if ts and ts > 86400000:
            try:
                day_str = datetime.fromtimestamp(ts / 1000).strftime("%Y-%m-%d")
                pd["daily"][day_str]["tokens"] += tokens
                pd["daily"][day_str]["sessions"] += 1
                pd["daily"][day_str]["messages"] += msgs
            except (OSError, ValueError):
                pass

        directory = row["directory"] or ""
        if directory:
            parts = directory.rstrip("/").split("/")
            project_name = parts[-1] if parts else directory
            pd["projects"][project_name]["tokens"] += tokens
            pd["projects"][project_name]["sessions"] += 1

    for prov_id, pd in provider_data.items():
        models_list = [{"model": m, **v} for m, v in pd["models"].items()]
        models_list.sort(key=lambda x: x["costUSD"], reverse=True)
        result[prov_id] = {
            "totalTokens": pd["totalTokens"],
            "totalCostUSD": round(pd["totalCostUSD"], 4),
            "totalSessions": pd["totalSessions"],
            "totalMessages": pd["totalMessages"],
            "models": models_list,
            "daily": [{"date": d, **v} for d, v in sorted(pd["daily"].items())],
            "projects": sorted(
                [{"project": p, **v} for p, v in pd["projects"].items()],
                key=lambda x: x["tokens"], reverse=True
            )[:15],
        }

    return result


def _merge_opencode_into_provider(base: dict, opencode_data: dict, app_label: str) -> dict:
    if not opencode_data:
        return base
    base["totalTokens"] += opencode_data.get("totalTokens", 0)
    base["totalCostUSD"] = round(base["totalCostUSD"] + opencode_data.get("totalCostUSD", 0), 2)
    base["totalSessions"] += opencode_data.get("totalSessions", 0)
    base["totalMessages"] += opencode_data.get("totalMessages", 0)

    existing_models = {m["model"]: m for m in base.get("models", [])}
    for m in opencode_data.get("models", []):
        if m["model"] in existing_models:
            em = existing_models[m["model"]]
            em["totalTokens"] += m.get("totalTokens", 0)
            em["costUSD"] = round(em.get("costUSD", 0) + m.get("costUSD", 0), 2)
            for field in ("inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"):
                em[field] = em.get(field, 0) + m.get(field, 0)
        else:
            existing_models[m["model"]] = {**m}
    base["models"] = sorted(existing_models.values(), key=lambda x: x.get("costUSD", 0), reverse=True)

    daily_map = {d["date"]: d for d in base.get("daily", [])}
    for d in opencode_data.get("daily", []):
        if d["date"] in daily_map:
            daily_map[d["date"]]["tokens"] += d.get("tokens", 0)
            daily_map[d["date"]]["sessions"] += d.get("sessions", 0)
            daily_map[d["date"]]["messages"] += d.get("messages", 0)
        else:
            daily_map[d["date"]] = {**d}
    base["daily"] = [v for _, v in sorted(daily_map.items())]

    app_breakout = base.get("appBreakout", [])
    app_breakout.append({
        "app": app_label,
        "tokens": opencode_data.get("totalTokens", 0),
        "sessions": opencode_data.get("totalSessions", 0),
    })
    base["appBreakout"] = app_breakout
    return base


def collect_gemini(opencode_google: dict | None = None) -> dict[str, Any]:
    base = _empty_provider("gemini")
    base["displayName"] = "Gemini"
    if opencode_google:
        base["totalTokens"] = opencode_google.get("totalTokens", 0)
        base["totalCostUSD"] = round(opencode_google.get("totalCostUSD", 0), 4)
        base["totalSessions"] = opencode_google.get("totalSessions", 0)
        base["totalMessages"] = opencode_google.get("totalMessages", 0)
        base["models"] = opencode_google.get("models", [])
        base["daily"] = opencode_google.get("daily", [])
        base["projects"] = opencode_google.get("projects", [])
        base["appBreakout"] = [
            {"app": "Gemini", "tokens": opencode_google.get("totalTokens", 0), "sessions": opencode_google.get("totalSessions", 0)},
        ]
    return base


def _empty_provider(name: str) -> dict[str, Any]:
    display_names = {
        "claude": "Claude Code",
        "codex": "Codex (OpenAI)",
        "gemini": "Gemini",
    }
    return {
        "provider": name,
        "displayName": display_names.get(name, name.title()),
        "totalTokens": 0,
        "totalCostUSD": 0,
        "totalSessions": 0,
        "totalMessages": 0,
        "models": [],
        "daily": [],
        "projects": [],
        "firstSession": "",
        "hourCounts": {},
        "appBreakout": [],
    }


# ── Provider availability ────────────────────────────────────────────────────

def check_availability() -> dict[str, dict]:
    avail: dict[str, dict] = {}

    sub_claude = SUBSCRIPTION_INFO.get("claude", {})
    avail["claude"] = {
        "available": True,
        "plan": sub_claude.get("plan", "Unknown"),
        "refreshes": "Monthly (billing cycle)",
        "notes": sub_claude.get("notes", ""),
    }

    sub_codex = SUBSCRIPTION_INFO.get("codex", {})
    avail["codex"] = {
        "available": True,
        "plan": sub_codex.get("plan", "Unknown"),
        "refreshes": "Monthly (billing cycle)",
        "notes": sub_codex.get("notes", ""),
    }

    sub_gemini = SUBSCRIPTION_INFO.get("gemini", {})
    avail["gemini"] = {
        "available": True,
        "plan": sub_gemini.get("plan", "Free"),
        "refreshes": "Daily (token bucket)",
        "notes": sub_gemini.get("notes", ""),
    }

    return avail


# ── Cache savings ─────────────────────────────────────────────────────────────

def _calc_cache_savings(claude_provider: dict | None) -> dict[str, Any]:
    if not claude_provider:
        return {"totalCacheReadTokens": 0, "totalCacheWriteTokens": 0, "savedCostUSD": 0.0, "models": []}

    total_cache_read = 0
    total_cache_write = 0
    total_saved = 0.0
    model_breakdown = []

    for m in claude_provider.get("models", []):
        cr = m.get("cacheReadTokens", 0)
        cw = m.get("cacheWriteTokens", 0)
        if cr == 0 and cw == 0:
            continue
        pricing = CLAUDE_PRICING.get(m["model"], DEFAULT_CLAUDE_PRICING)
        saved = _per_m(cr, pricing["input"] - pricing["cache_read"])
        total_cache_read += cr
        total_cache_write += cw
        total_saved += saved
        total_in = m.get("inputTokens", 0) + cr + cw
        hit_rate = (cr / total_in * 100) if total_in > 0 else 0.0
        model_breakdown.append({
            "model": m["model"],
            "cacheReadTokens": cr,
            "cacheWriteTokens": cw,
            "savedCostUSD": round(saved, 4),
            "hitRate": round(hit_rate, 1),
        })

    return {
        "totalCacheReadTokens": total_cache_read,
        "totalCacheWriteTokens": total_cache_write,
        "savedCostUSD": round(total_saved, 2),
        "models": model_breakdown,
    }


def _get_data_range(providers: list[dict]) -> dict[str, str]:
    all_dates: list[str] = []
    for p in providers:
        for d in p.get("daily", []):
            dt = d.get("date", "")
            if dt:
                all_dates.append(dt)
        fs = p.get("firstSession", "")
        if fs:
            all_dates.append(fs[:10])
    if not all_dates:
        return {"from": "", "to": date.today().isoformat()}
    return {"from": min(all_dates), "to": max(all_dates)}


def _calc_last24h(providers: list[dict]) -> dict[str, Any]:
    now = datetime.now()
    cutoff_day = (now - timedelta(hours=24)).date().isoformat()
    today = now.date().isoformat()

    tokens = sessions = messages = 0
    cost = 0.0
    provider_tokens: dict[str, int] = {}
    cache_read = cache_write = 0

    for p in providers:
        p_tokens = 0
        for day in p.get("daily", []):
            dt = day.get("date", "")
            if dt == today or dt == cutoff_day:
                p_tokens += day.get("tokens", 0)
                sessions += day.get("sessions", 0)
                messages += day.get("messages", 0)
        tokens += p_tokens
        provider_tokens[p["provider"]] = p_tokens
        if p["totalTokens"] > 0 and p_tokens > 0:
            cost += p["totalCostUSD"] * (p_tokens / p["totalTokens"])
        if p["provider"] == "claude":
            for m in p.get("models", []):
                cache_read += m.get("cacheReadTokens", 0)
                cache_write += m.get("cacheWriteTokens", 0)

    return {
        "tokens": tokens, "sessions": sessions, "messages": messages,
        "costUSD": round(cost, 2), "providerTokens": provider_tokens,
        "cacheReadTokens": cache_read, "cacheWriteTokens": cache_write,
    }


def aggregate(providers: list[dict]) -> dict[str, Any]:
    total_tokens = sum(p["totalTokens"] for p in providers)
    total_cost = sum(p["totalCostUSD"] for p in providers)
    total_sessions = sum(p["totalSessions"] for p in providers)
    total_messages = sum(p["totalMessages"] for p in providers)
    total_monthly_sub = sum(
        SUBSCRIPTION_INFO.get(p["provider"], {}).get("monthlyCost", 0)
        for p in providers
    )
    value_ratio = total_cost / total_monthly_sub if total_monthly_sub > 0 else 0.0

    daily_merged: dict[str, dict] = defaultdict(lambda: {"tokens": 0, "sessions": 0, "messages": 0})
    for p in providers:
        for day in p.get("daily", []):
            dt = day["date"]
            daily_merged[dt]["tokens"] += day.get("tokens", 0)
            daily_merged[dt]["sessions"] += day.get("sessions", 0)
            daily_merged[dt]["messages"] += day.get("messages", 0)
    daily_agg = [{"date": d, **v} for d, v in sorted(daily_merged.items())]

    today = date.today()
    last_14 = [(today - timedelta(days=i)).isoformat() for i in range(13, -1, -1)]
    daily_lookup = {d["date"]: d for d in daily_agg}
    daily_chart = [
        {"date": day_str, **{k: daily_lookup.get(day_str, {}).get(k, 0) for k in ("tokens", "sessions", "messages")}}
        for day_str in last_14
    ]

    provider_daily_chart = {}
    for p in providers:
        p_lookup = {d["date"]: d for d in p.get("daily", [])}
        provider_daily_chart[p["provider"]] = [
            {"date": day_str, "tokens": p_lookup.get(day_str, {}).get("tokens", 0)}
            for day_str in last_14
        ]

    all_app_breakout = []
    for p in providers:
        all_app_breakout.extend(p.get("appBreakout", []))

    availability = check_availability()

    subscriptions = {}
    for p in providers:
        prov = p["provider"]
        sub = SUBSCRIPTION_INFO.get(prov, {})
        subscriptions[prov] = {
            "monthlyCost": sub.get("monthlyCost", 0),
            "plan": sub.get("plan", "Unknown"),
            "refreshCycle": sub.get("refreshCycle", "unknown"),
            "notes": sub.get("notes", ""),
            "dailyAllowance": sub.get("dailyAllowance", 0),
        }

    claude_provider = next((p for p in providers if p["provider"] == "claude"), None)
    cache_savings = _calc_cache_savings(claude_provider)

    return {
        "generated": datetime.now().isoformat(),
        "dataRange": _get_data_range(providers),
        "aggregate": {
            "totalTokens": total_tokens,
            "totalCostUSD": round(total_cost, 2),
            "totalSessions": total_sessions,
            "totalMessages": total_messages,
            "totalMonthlySub": total_monthly_sub,
            "valueRatio": round(value_ratio, 2),
        },
        "dailyChart": daily_chart,
        "providerDailyChart": provider_daily_chart,
        "last14Days": last_14,
        "providers": providers,
        "subscriptions": subscriptions,
        "availability": availability,
        "appBreakout": all_app_breakout,
        "cacheSavings": cache_savings,
        "projectCacheSavings": _collect_project_cache_savings(),
        "last24h": _calc_last24h(providers),
    }


def main() -> int:
    opencode_data = collect_opencode()

    claude = collect_claude()
    codex = collect_codex()

    if "anthropic" in opencode_data:
        _merge_opencode_into_provider(claude, opencode_data["anthropic"], "OpenCode (Anthropic)")
    if "openai" in opencode_data:
        _merge_opencode_into_provider(codex, opencode_data["openai"], "OpenCode (OpenAI)")

    gemini = collect_gemini(opencode_data.get("google"))
    if "opencode" in opencode_data:
        _merge_opencode_into_provider(gemini, opencode_data["opencode"], "OpenCode (Other)")

    providers = [p for p in [claude, codex, gemini] if p["totalTokens"] > 0 or p["totalSessions"] > 0]
    if not providers:
        providers = [claude]

    result = aggregate(providers)
    json.dump(result, sys.stdout, indent=2)
    print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
