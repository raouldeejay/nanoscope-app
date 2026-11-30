#!/usr/bin/env bash
# Build the web UI into agent/ui_dist for --serve-ui.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/web"
npm ci --prefer-offline 2>/dev/null || npm install
npm run build
rm -rf "$ROOT/agent/ui_dist"
mkdir -p "$ROOT/agent/ui_dist"
cp -R "$ROOT/web/dist/." "$ROOT/agent/ui_dist/"
echo "UI built → agent/ui_dist/"
