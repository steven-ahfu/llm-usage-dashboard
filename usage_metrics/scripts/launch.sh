#!/usr/bin/env bash
# Launch the LLM Usage Dashboard TUI
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DASH_DIR="$SCRIPT_DIR/../dashboard"
BUN_BIN="$(command -v bun || true)"
if [ -z "$BUN_BIN" ] && [ -x "$HOME/.bun/bin/bun" ]; then
  BUN_BIN="$HOME/.bun/bin/bun"
fi
if [ -z "$BUN_BIN" ]; then
  echo "bun not found. Install Bun first: https://bun.sh" >&2
  exit 1
fi

native_package=""
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) native_package="@opentui/core-linux-x64" ;;
  Darwin-arm64) native_package="@opentui/core-darwin-arm64" ;;
  Darwin-x86_64) native_package="@opentui/core-darwin-x64" ;;
esac

# Install deps if needed
if [ -n "$native_package" ] && [ -d "$DASH_DIR/node_modules" ] && [ ! -d "$DASH_DIR/node_modules/$native_package" ]; then
  echo "Installing OpenTUI native package for $(uname -s) $(uname -m)..."
  cd "$DASH_DIR" && "$BUN_BIN" add -d "$native_package" >/dev/null
fi

if [ ! -d "$DASH_DIR/node_modules" ]; then
  echo "Installing dashboard dependencies..."
  cd "$DASH_DIR" && "$BUN_BIN" install --frozen-lockfile 2>/dev/null || "$BUN_BIN" install
fi

exec "$BUN_BIN" run "$DASH_DIR/src/index.tsx"
