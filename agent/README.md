# nanoscope-agent

Installable Python package that talks to a BitScope Nano over USB serial
(Atomic Bytecode protocol). **Does not require BitScope BitLib** on the host.

## Install (portable, isolated)

Uses a project-local `.venv` only — nothing is installed into the system Python.

```bash
# from repo root, or from this directory
cd agent
uv sync --extra dev          # creates .venv + installs this package editable
uv run nanoscope-agent       # http://127.0.0.1:8787
uv run pytest
uv run python scripts/spike_identify.py
```

Without `uv`:

```bash
python3.11 -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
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
