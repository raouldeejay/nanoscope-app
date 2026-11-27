# nanoscope-agent

Installable Python package that talks to a BitScope Nano over USB serial
(Atomic Bytecode protocol). **Does not require BitScope BitLib** on the host.

## Install (portable, isolated)

Uses a project-local `.venv` only — nothing is installed into the system Python.

```bash
# from this directory
cd agent
# --no-editable installs a real wheel into .venv (more reliable than editable
# .pth links on some hosts / cloud-synced paths). Re-run after code changes.
uv sync --extra dev --no-editable
uv run nanoscope-agent       # http://127.0.0.1:8787
uv run pytest
uv run nanoscope-spike
```

Without `uv`:

```bash
python3.11 -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install ".[dev]"         # or: pip install -e ".[dev]" for live edits
nanoscope-agent
```

## Backends

| Backend | Package dependency | Host risk |
|---------|-------------------|-----------|
| `simulator` | none beyond this package | none (no USB) |
| `protocol` | `pyserial` (PyPI) | opens FTDI serial on **localhost agent only** |
| `bitlib` (optional, later) | vendor `.so`/`.dll` | Linux-focused; not required for Mac |

The agent binds `127.0.0.1` by default so USB control stays on the machine that
has the scope plugged in.
