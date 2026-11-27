# Nanoscope

Modern web UI + host agent for the BitScope Nano (BS10).

## What “library” means here

| Piece | In this repo? | Notes |
|-------|---------------|--------|
| **nanoscope-agent** | Yes — installable Python package (`agent/`) | Protocol driver + FastAPI. Uses **PyPI** deps only (`fastapi`, `pyserial`, …). |
| **nanoscope-web** | Yes — npm package (`web/`) | React UI. Locked via `package-lock.json`. |
| **BitLib (vendor)** | **Not required** | Old BitScope C library. Missing/unreliable on modern macOS. Optional later on Linux only. |
| **Host system Python/Node** | Untouched | Everything installs into `agent/.venv` and `web/node_modules`. |

USB risk stays on the host that runs the agent (needs the FTDI device). The agent listens on **`127.0.0.1` only** by default. Docker is used for the **UI image**, not for USB.

## Portable bootstrap (any Mac/Linux with Python 3.11+ and Node 20+)

```bash
./scripts/bootstrap.sh
```

Or manually:

```bash
# Agent — reproducible lockfile (uv.lock committed)
cd agent
uv sync --extra dev --no-editable
uv run pytest
uv run nanoscope-agent          # http://127.0.0.1:8787

# UI
cd ../web
npm ci
npm run dev                     # http://127.0.0.1:5173 — Simulator → Run
```

## Hardware (protocol backend)

1. Close other BitScope apps.
2. Prefer **direct USB** first (hubs often fail to enumerate FTDI).
3. Then:

```bash
cd agent
uv run nanoscope-spike
# or: uv run python scripts/spike_identify.py
```

API:

```bash
curl -X POST http://127.0.0.1:8787/device/open \
  -H 'content-type: application/json' \
  -d '{"backend":"protocol"}'
```

## Docker (UI only)

```bash
docker compose up --build
# static UI on :8080 — agent still runs on the host for USB
```
