#!/usr/bin/env bash
# Portable setup: project-local venvs/node_modules only. No system package installs.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "== agent (uv / pip, local .venv) =="
cd "$ROOT/agent"
if command -v uv >/dev/null 2>&1; then
  uv sync --extra dev
  uv run pytest -q
else
  python3 -m venv .venv
  # shellcheck disable=SC1091
  source .venv/bin/activate
  pip install -U pip
  pip install -e ".[dev]"
  pytest -q
fi

echo "== web (npm, local node_modules) =="
cd "$ROOT/web"
npm ci || npm install
npm test

echo "Bootstrap OK. Start with:"
echo "  cd agent && uv run nanoscope-agent"
echo "  cd web && npm run dev"
