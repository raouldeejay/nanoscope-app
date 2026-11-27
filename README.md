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

## Portable bootstrap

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
npm run dev                     # http://127.0.0.1:5173
```

In the UI: **Simulator** for demo, or **Nano USB** when the FT245R is plugged in.

## Platform notes

| Platform | Status |
|----------|--------|
| **macOS Intel** | Primary. Verified protocol identify + analog capture on FT245R (`/dev/cu.usbserial-*`). |
| **Linux Debian / Raspberry Pi** | Same agent + browser. Install via `uv sync` / `npm ci`. FTDI appears as `/dev/ttyUSB*`. |
| **Pi Zero W (armhf)** | Supported by design (native agent, prebuilt UI, optional remote browser). Not a v1 must-pass. No Docker on-device. |
| **Windows / WSL** | Last. Prefer WSL2 with USB/IP or native Python + browser. Docs only for v1. |

## Hardware (protocol backend)

1. Close other BitScope apps (busy port → HTTP 409).
2. Prefer a working USB path (hubs can fail to enumerate; FT245R must show in System Report).
3. Spike:

```bash
cd agent
uv run nanoscope-spike
```

API:

```bash
curl -X POST http://127.0.0.1:8787/device/open \
  -H 'content-type: application/json' \
  -d '{"backend":"protocol"}'
```

### Behaviour notes

- Unplug mid-capture → agent capture errors; UI shows error / reconnect.
- Busy serial port → clear busy error on open.
- Browser refresh while capturing → last WebSocket disconnect stops capture (v1).
- Wave generator: fully concurrent on **simulator**; protocol hardware mapping still reports `supported: false` when enabling (Scope/Logic keep working).

## Docker (UI only)

```bash
docker compose up --build
# static UI on :8080 — agent still runs on the host for USB
```

Compose serves static files only (no API/WebSocket proxy). For a working UI against the agent, use Vite (`npm run dev` in `web/`) which proxies `/device`, `/capture`, `/generator`, and `/ws` to `http://127.0.0.1:8787`.
