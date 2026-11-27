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

Hardware (protocol backend) and the web UI land in later tasks.
