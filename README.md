# Nanoscope

Modern web UI + host agent for the BitScope Nano (BS10). Protocol-first on macOS; BitLib optional on Linux.

## Quick start (simulator)

```bash
# Agent
cd agent
uv venv --python 3.13 .venv
uv pip install -e ".[dev]"
.venv/bin/nanoscope-agent
# listens on http://127.0.0.1:8787
```

Open a device in simulator mode:

```bash
curl -X POST http://127.0.0.1:8787/device/open -H 'content-type: application/json' -d '{"backend":"simulator"}'
curl http://127.0.0.1:8787/health
```

## Web UI (Scope MVP)

```bash
# Terminal 1 — agent (simulator)
cd agent && .venv/bin/nanoscope-agent

# Terminal 2 — UI
cd web && npm install && npm run dev
# open http://127.0.0.1:5173 — click Simulator, then Run
```

## Protocol backend (hardware)

Close other BitScope software first. Plug in the Nano, then:

```bash
cd agent
PYTHONPATH=src .venv/bin/python scripts/spike_identify.py
```

Or via API after starting the agent:

```bash
curl -X POST http://127.0.0.1:8787/device/open \
  -H 'content-type: application/json' \
  -d '{"backend":"protocol"}'
```

Docker (static UI only; agent still on host):

```bash
docker compose up --build
# UI at http://127.0.0.1:8080 — point API via Vite proxy in dev;
# for compose-only, run agent on host and use a reverse proxy or browser on same machine with CORS later.
```
