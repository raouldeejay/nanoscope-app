# Nanoscope

Modern Scope / Logic / Wave UI for the **BitScope Nano (BS10)**, with a host agent that talks USB (or a built-in simulator).

The agent binds to **`127.0.0.1` only** by default. USB stays on the host that runs the agent. Nothing is installed into system Python or global Node — only `agent/.venv` and `web/node_modules`.

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|--------|
| [uv](https://docs.astral.sh/uv/) | recent | Preferred for the agent. Without it, bootstrap falls back to `python3 -m venv` + pip. |
| Python | 3.11+ | Used by uv / venv inside `agent/`. |
| Node.js | 20+ | For the web UI (`npm`). |
| Browser | any modern | Chrome / Safari / Firefox. |

**Hardware (optional):** BitScope Nano with FT245R enumerated (macOS: `/dev/cu.usbserial-*`; Linux: `/dev/ttyUSB*`). Close other BitScope software first or open will return HTTP 409 (busy).

Analog Scope uses **channel A (CHA BNC)** only by default. A floating input shows a flat mid-scale line (~3 V); connect the probe ground and tip to a real signal on CHA. Logic channels are off until enabled. Hardware Wave → CHA loopback is not wired in the agent yet (simulator Wave works).

---

## Install

From the repo root:

```bash
./scripts/bootstrap.sh
```

That syncs the agent (`uv sync --extra dev --no-editable`), runs agent tests, installs the UI (`npm ci`), and runs UI tests.

**Manual install** (same result):

```bash
# Agent
cd agent
uv sync --extra dev --no-editable

# UI
cd ../web
npm ci
```

On cloud-synced paths (e.g. iCloud), keep `--no-editable` so the package installs as a wheel into the venv.

---

## Usage

### App mode (one command)

After bootstrap, from the repo root:

```bash
./scripts/run-app.sh          # macOS / Linux / Pi
# scripts\run-app.bat         # Windows
```

This builds the UI if needed, starts the agent with `--app --serve-ui`, and opens the browser at **http://127.0.0.1:8787/**. Closing the browser tab shuts down the agent. Use `./scripts/run-app.sh --rebuild` to force a UI rebuild. Add `--allow-lan` to bind `0.0.0.0` (e.g. Pi agent + laptop browser).

Frozen single-file installers (dmg / deb / zip) are planned next; this path is the portable foundation.

### Dev mode (two processes)

For UI hot-reload you need **two processes**: the agent (API + USB) and Vite (proxies API/WebSocket).

#### 1. Start the agent

```bash
cd agent
uv run nanoscope-agent
```

Listens at **http://127.0.0.1:8787** (`/health` should return `{"ok":true,"app_mode":false}`). Dev mode keeps the agent up after browser refresh.

#### 2. Start the UI

In a second terminal:

```bash
cd web
npm run dev
```

Open **http://127.0.0.1:5173**.

#### 3. Connect in the browser

| Button | When to use |
|--------|-------------|
| **Simulator** | No hardware — demo waveforms and the Wave generator. |
| **Nano USB** | Real BS10 plugged in (FT245R visible to the OS). |
| **Disconnect** | Stops capture and closes the device/port. |

Then open **Scope**, **Logic**, or **Wave**:

- **Scope** — analog (and mixed) display, timebase, cursors, compact generator.
- **Logic** — digital lanes.
- **Wave** — waveform generator panel (full concurrent gen on simulator; hardware gen not mapped yet → `supported: false` when enabled, capture still works).

**Run** starts continuous capture; **Stop** ends it. Use **Frame | Stream** for classic Run vs soft-stream (smaller Size for live cadence). **Record** appends every published frame to a host JSONL file under `~/Documents/nanoscope-recordings/` (independent of Frame/Stream; keeps capture alive if the browser tab closes while recording). Refreshing the browser while capturing disconnects the WebSocket and stops capture unless Record is active (v1).

### Quick hardware check (no UI)

```bash
cd agent
uv run nanoscope-spike
```

Or via API after the agent is running:

```bash
curl -X POST http://127.0.0.1:8787/device/open \
  -H 'content-type: application/json' \
  -d '{"backend":"protocol"}'
```

Use `"backend":"simulator"` for a dry run without USB.

---

## Platform notes

| Platform | Status |
|----------|--------|
| **macOS Intel** | Primary. Protocol identify + analog capture verified on FT245R. |
| **Linux Debian / Raspberry Pi** | Same agent + browser. FTDI as `/dev/ttyUSB*`. |
| **Pi Zero W (armhf)** | Supported by design; not a v1 must-pass. No Docker on-device. |
| **Windows / WSL** | Later. Prefer WSL2 + USB/IP or native Python + browser. |

**BitLib** (vendor C library) is **not required**. The agent uses the open protocol over serial.

---

## Docker (static UI only)

```bash
docker compose up --build
```

Serves the built UI on **:8080** only — **no** API/WebSocket proxy. For a working setup against USB, run the host agent + `npm run dev` as above (Vite proxies `/device`, `/capture`, `/generator`, and `/ws` to `http://127.0.0.1:8787`).

---

## Behaviour notes

- Unplug mid-capture → agent capture errors; UI shows error (reconnect via **Nano USB** / **Simulator**).
- Busy serial port → clear busy error on open (HTTP 409).
- Invalid sample rate / buffer size → agent clamps and returns `warnings`.
- Wave generator concurrent with Scope capture on **simulator**; protocol hardware mapping still reports unsupported when enabling.
