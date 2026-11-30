#!/usr/bin/env bash
# One-command app mode: serve UI from the agent, open browser, exit when the tab closes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UI_DIST="$ROOT/agent/ui_dist"

REBUILD=0
AGENT_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --rebuild) REBUILD=1 ;;
    *) AGENT_ARGS+=("$arg") ;;
  esac
done

if [[ "$REBUILD" -eq 1 || ! -f "$UI_DIST/index.html" ]]; then
  "$ROOT/scripts/build-ui.sh"
fi

cd "$ROOT/agent"
if command -v uv >/dev/null 2>&1; then
  # Ensure package reflects local src (wheel install).
  uv sync --extra dev --no-editable -q
  exec uv run nanoscope-agent --app --serve-ui "$UI_DIST" ${AGENT_ARGS[@]+"${AGENT_ARGS[@]}"}
else
  # shellcheck disable=SC1091
  source .venv/bin/activate
  exec nanoscope-agent --app --serve-ui "$UI_DIST" ${AGENT_ARGS[@]+"${AGENT_ARGS[@]}"}
fi
