# Nanoscope V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a modern browser UI plus host agent that drives a BitScope Nano (BS10) for Scope, Logic, and Wave — protocol-first on macOS Intel, without depending on abandoned BitLib/DSO binaries.

**Architecture:** Native Python host agent exposes REST + WebSocket on localhost. Pluggable `DeviceBackend` (`SimulatorBackend`, `ProtocolBackend`, optional later `BitLibBackend`). React/Vite UI talks to the agent; Docker Compose serves the UI on stronger hosts. Generator runs concurrently with capture.

**Tech Stack:** Python 3.11+, FastAPI, uvicorn, pyserial, pytest; TypeScript, React, Vite, Canvas 2D; Docker Compose for UI.

**Spec:** `docs/superpowers/specs/2026-11-27-nanoscope-design.md`

## Global Constraints

- Protocol-first on Mac; BitLib not required for Mac success.
- V1 instruments only: Scope (+ MIXED), Logic, Wave; generate-while-capturing.
- Platforms: macOS Intel verified first; Linux Debian/raspi second; Windows/WSL docs last (not a blocker).
- Pi Zero W / armhf: supported by design, not a v1 must-pass.
- Agent binds `127.0.0.1` by default; LAN bind only via explicit flag.
- Docker packages UI only; USB agent stays on host (no Docker-required path on Mac/Pi Zero W).
- Synthetic simulator is CI/demo default.
- Probe attenuation in channel model (1× / 10× / …).

## Review Focus

- Device unplugged mid-capture → agent stops cleanly, UI shows disconnected/error, no crash loop. (Task 2 / Task 7)
- Serial port busy (another app holds FTDI) → clear busy error on connect, not hang. (Task 4)
- Generator parameter change during active Scope capture → capture continues; new gen settings apply. (Task 6)
- Invalid sample rate / buffer size from UI → agent clamps or rejects with structured error; no silent garbage frames. (Task 2)
- Browser refresh while capturing → reconnect WS, restore status; agent may keep capturing or stop per documented API (prefer stop on last client disconnect). (Task 3 / Task 7)

---

## File structure

```
nanoscope-app/
  README.md
  docker-compose.yml
  agent/
    pyproject.toml
    src/nanoscope_agent/
      __init__.py
      main.py                 # uvicorn entry, app factory
      config.py               # host/port/bind, backend selection
      models.py               # pydantic: ChannelConfig, CaptureConfig, GeneratorConfig, Frame
      api/
        rest.py               # /health /device /capture /generator
        ws.py                 # /ws/frames
      backends/
        base.py               # DeviceBackend Protocol/ABC
        simulator.py
        protocol/
          __init__.py
          serial_link.py      # open/list ports, read/write with echo handshake
          bytecode.py         # low-level command helpers
          bs10.py             # BS10 configure/capture/generator
      capture/
        session.py            # run/stop/single loop → Frame publisher
      generator/
        controller.py         # apply GeneratorConfig via backend (concurrent)
    tests/
      test_models.py
      test_simulator.py
      test_session.py
      test_api.py
      test_serial_link.py
      test_bytecode.py
      test_bs10_protocol.py   # mocked serial
      test_generator.py
  web/
    package.json
    vite.config.ts
    index.html
    src/
      main.tsx
      App.tsx
      api/client.ts
      api/types.ts
      state/instrumentStore.ts
      components/
        ConnectionBar.tsx
        InstrumentTabs.tsx
        WaveformCanvas.tsx
        LogicLanes.tsx
        ChannelPanel.tsx
        TimebasePanel.tsx
        TriggerPanel.tsx
        CursorReadouts.tsx
        GeneratorPanel.tsx
      pages/
        ScopePage.tsx
        LogicPage.tsx
        WavePage.tsx
    Dockerfile
    nginx.conf                # optional static serve
```

---

### Task 1: Agent scaffold + DeviceBackend + SimulatorBackend

**Files:**
- Create: `agent/pyproject.toml`
- Create: `agent/src/nanoscope_agent/{__init__,main,config,models}.py`
- Create: `agent/src/nanoscope_agent/backends/{base,simulator}.py`
- Create: `agent/src/nanoscope_agent/api/rest.py`
- Create: `agent/tests/{test_models,test_simulator,test_api}.py`
- Create: `README.md` (minimal: how to run agent in simulator mode)

**Interfaces:**
- Produces:
  - `class DeviceBackend(Protocol)` with:
    - `async def open(self) -> DeviceInfo`
    - `async def close(self) -> None`
    - `async def configure(self, config: CaptureConfig) -> CaptureConfig`  # returns applied/clamped
    - `async def capture_frame(self) -> Frame`
    - `async def set_generator(self, config: GeneratorConfig) -> GeneratorConfig`
    - `async def get_status(self) -> DeviceStatus`
  - `DeviceInfo(id: str, name: str, backend: str)`
  - `ChannelConfig(id: str, kind: Literal["analog","logic"], enabled: bool, range_v: float | None, offset_v: float, scale: float, attenuation: float)`
  - `CaptureConfig(channels: list[ChannelConfig], sample_rate_hz: float, capture_size: int, trigger: TriggerConfig | None)`
  - `TriggerConfig(source: str, edge: Literal["rising","falling","level"], level_v: float | None, mode: Literal["auto","normal","single"])`
  - `GeneratorConfig(enabled: bool, wave: Literal["sine","ramp","step","exponent"], frequency_hz: float, amplitude_v: float, offset_v: float, symmetry: float)`
  - `Frame(t0: float, dt: float, channels: list[ChannelSamples])`
  - `ChannelSamples(id: str, kind: Literal["analog","logic"], samples: list[float] | list[int])`
  - `SimulatorBackend` implementing `DeviceBackend` (sine/logic synthetic data)
  - REST: `GET /health` → `{ok: true}`; `GET /device` → status; `POST /device/open` body `{backend: "simulator"|"protocol", port?: str}`

- [ ] **Step 1: Write failing tests** for `SimulatorBackend.configure` clamps `capture_size` to `1..12000`, and `capture_frame` returns enabled channels only with `len(samples)==capture_size`.

```python
async def test_simulator_clamps_capture_size():
    backend = SimulatorBackend()
    await backend.open()
    applied = await backend.configure(CaptureConfig(
        channels=[ChannelConfig(id="A", kind="analog", enabled=True, range_v=5.0, offset_v=0.0, scale=1.0, attenuation=1.0)],
        sample_rate_hz=1e6,
        capture_size=999999,
        trigger=None,
    ))
    assert applied.capture_size == 12000

async def test_simulator_frame_shape():
    # open, configure size=256, capture_frame → one analog channel, 256 floats
    ...
```

- [ ] **Step 2: Run tests — expect FAIL** (`pytest agent/tests/test_simulator.py -v`)

- [ ] **Step 3: Implement models, `DeviceBackend`, `SimulatorBackend`, FastAPI app with `/health` and `/device`**

- [ ] **Step 4: Run tests — expect PASS**; also `GET /health` returns 200 via `TestClient`

- [ ] **Step 5: Commit**

```bash
git add agent README.md
git commit -m "feat(agent): scaffold DeviceBackend and simulator"
```

---

### Task 2: Capture session + WebSocket frame stream

**Files:**
- Create: `agent/src/nanoscope_agent/capture/session.py`
- Create: `agent/src/nanoscope_agent/api/ws.py`
- Modify: `agent/src/nanoscope_agent/main.py`, `api/rest.py`
- Create: `agent/tests/test_session.py`
- Modify: `agent/tests/test_api.py`

**Interfaces:**
- Consumes: `DeviceBackend`, `CaptureConfig`, `Frame`
- Produces:
  - `class CaptureSession` with `start(config)`, `stop()`, `single(config)`, `subscribe() -> AsyncIterator[Frame]`, `state: Literal["idle","running","error"]`
  - REST: `POST /capture/start`, `POST /capture/stop`, `POST /capture/single`, `GET /capture/status`
  - WS: `/ws/frames` sends JSON frames (v1: JSON arrays; optimize later if needed)
  - On configure reject/clamp: REST returns applied config + `warnings: list[str]`
  - Last WebSocket client disconnect → `CaptureSession.stop()`

- [ ] **Step 1: Write failing test** `test_session_emits_frames_while_running` — start session with simulator, collect ≥3 frames within 2s, then stop; `test_invalid_rate_clamped` — `sample_rate_hz=0` → applied rate ≥ 1 and warning present.

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement `CaptureSession` + WS + REST capture endpoints**

- [ ] **Step 4: Run — expect PASS**; manual: `uvicorn` + websocat/browser smoke optional

- [ ] **Step 5: Commit** `feat(agent): capture session and websocket frames`

---

### Task 3: Web UI Scope MVP (simulator)

**Files:**
- Create: `web/package.json`, `vite.config.ts`, `index.html`, `tsconfig.json`
- Create: `web/src/{main,App}.tsx`, `api/{client,types}.ts`, `state/instrumentStore.ts`
- Create: `web/src/components/{ConnectionBar,InstrumentTabs,WaveformCanvas,ChannelPanel,TimebasePanel,TriggerPanel}.tsx`
- Create: `web/src/pages/ScopePage.tsx`
- Create: `web/Dockerfile`, `docker-compose.yml`
- Modify: `README.md` (run UI + agent simulator)

**Interfaces:**
- Consumes: REST/WS from Task 2 (`/device/open` with `simulator`, `/capture/*`, `/ws/frames`)
- Produces: Scope page — run/stop/single, CH-A/CH-B enable, timebase (maps to rate/size), basic trigger controls, canvas waveform

- [ ] **Step 1: Scaffold Vite React-TS app; add Vitest test** `WaveformCanvas` renders without throw given a stub `Frame` with 256 samples (jsdom or node canvas stub as project chooses).

- [ ] **Step 2: Run Vitest — expect FAIL** until component exists

- [ ] **Step 3: Implement Scope UI wired to agent** (dev proxy `vite.config.ts` → `http://127.0.0.1:8787`); dark instrument aesthetic per design

- [ ] **Step 4: Verify** — agent simulator + `npm run dev`: live sine on canvas; Docker Compose builds and serves static UI

- [ ] **Step 5: Commit** `feat(web): scope MVP against simulator`

---

### Task 4: Protocol spike + ProtocolBackend analog capture (macOS)

**Files:**
- Create: `agent/src/nanoscope_agent/backends/protocol/{serial_link,bytecode,bs10}.py`
- Create: `agent/src/nanoscope_agent/backends/protocol/__init__.py`
- Modify: `agent/src/nanoscope_agent/backends/base.py` only if needed
- Create: `agent/tests/{test_serial_link,test_bytecode,test_bs10_protocol}.py`
- Create: `agent/scripts/spike_identify.py` (manual hardware script)
- Modify: `README.md` (FTDI, close other BitScope apps, macOS port paths)

**Interfaces:**
- Consumes: `DeviceBackend`
- Produces:
  - `SerialLink.list_ports() -> list[PortInfo]`
  - `SerialLink.open(path: str)`; write command bytes; read echoed cmd + payload with timeout
  - Busy/open failure → raise `DeviceBusyError` / `DeviceOpenError` with clear message
  - `ProtocolBackend` (`backend="protocol"`) implementing open/configure/capture_frame for **at least CH-A analog**
  - Register map constants documented in `bs10.py` from BitScope programmers’ docs + spike notes
  - Generator methods may stub `NotImplementedError` until Task 6

- [ ] **Step 1: Write failing unit tests** with mocked serial: echo handshake (write `X` → read `X` then data); busy path raises `DeviceBusyError`

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement `serial_link` + `bytecode` helpers + minimal `ProtocolBackend` analog path** (derive BS10 commands from published manual / ScopeThing patterns; record spike findings in `docs/superpowers/specs/` note or comment block in `bs10.py`)

- [ ] **Step 4: Unit tests PASS**; **hardware check** on this Mac with Nano plugged in:

```bash
uv run python agent/scripts/spike_identify.py
# expect: port listed, device responds, one analog buffer printed / saved
```

If identify fails, stop and document blocker before proceeding to Logic — do not fake hardware success.

- [ ] **Step 5: Commit** `feat(agent): protocol backend analog capture for BS10`

---

### Task 5: Logic + MIXED on ProtocolBackend + Logic UI

**Files:**
- Modify: `agent/src/nanoscope_agent/backends/protocol/bs10.py`, `simulator.py` (logic lanes)
- Modify: `agent/tests/test_bs10_protocol.py`, `test_simulator.py`
- Create: `web/src/components/LogicLanes.tsx`
- Create: `web/src/pages/LogicPage.tsx`
- Modify: `ScopePage.tsx` / store to enable MIXED (analog + logic in one frame)

**Interfaces:**
- `CaptureConfig` with mixed analog+logic enabled channels → single `Frame` containing both kinds
- Logic samples as `list[int]` 0/1 (or packed — pick one and stick to it in `models.py`; prefer 0/1 list for v1 clarity)
- UI Logic page + Scope shows logic lanes when enabled

- [ ] **Step 1: Failing tests** — simulator MIXED frame has `A` floats and `D0`..`D7` ints; protocol mock returns logic channel when enabled

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement MIXED/logic in backends + Logic UI**

- [ ] **Step 4: Tests PASS**; hardware: enable D0–D3 + CH-A if probes available

- [ ] **Step 5: Commit** `feat: mixed-signal capture and logic UI`

---

### Task 6: Wave generator (concurrent with capture)

**Files:**
- Create: `agent/src/nanoscope_agent/generator/controller.py`
- Modify: `agent/src/nanoscope_agent/backends/protocol/bs10.py`, `simulator.py`
- Modify: `agent/src/nanoscope_agent/api/rest.py` → `POST /generator`
- Create: `agent/tests/test_generator.py`
- Create: `web/src/pages/WavePage.tsx`
- Create/Modify: `web/src/components/GeneratorPanel.tsx` (full on Wave; compact on Scope/Logic)

**Interfaces:**
- `POST /generator` applies `GeneratorConfig` **without** requiring capture stop
- `SimulatorBackend.set_generator` affects synthetic waveform frequency/amplitude for demo
- `ProtocolBackend.set_generator` programs BS10 VSR if spike mapped registers; else returns `501`/`supported: false` with clear UI message — Scope/Logic still work
- Compact `GeneratorPanel` visible on Scope/Logic when `enabled`

- [ ] **Step 1: Failing test** `test_set_generator_while_session_running` — start capture, `set_generator`, still receive frames; simulator frequency change reflected in subsequent frames (FFT peak or zero-crossing period within tolerance)

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement generator controller + UI**

- [ ] **Step 4: Tests PASS**; hardware: enable gen, loop WavePort to CH-A if possible

- [ ] **Step 5: Commit** `feat: concurrent waveform generator`

---

### Task 7: Cursors, measurements, connection UX, docs polish

**Files:**
- Create: `web/src/components/CursorReadouts.tsx`
- Modify: `WaveformCanvas.tsx`, `LogicLanes.tsx`, `ConnectionBar.tsx`, `instrumentStore.ts`
- Modify: `agent` disconnect/error paths as needed
- Modify: `README.md` (macOS Intel, Debian/raspi, Pi Zero W by-design notes, Windows/WSL last)
- Modify: `docker-compose.yml` if needed

**Interfaces:**
- Two time cursors + two voltage cursors; show Δt, 1/Δt, ΔV; Vpp on focused analog channel
- Connection states: disconnected / connecting / ready / capturing / error
- Attenuation changes scale voltage cursors
- Document: unplug mid-capture → error state; busy port → message; refresh → stop on last WS disconnect

- [ ] **Step 1: Failing Vitest** for Δt/ΔV computation helper given cursor positions + `dt`/scale

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement cursors + connection UX + README platform sections**

- [ ] **Step 4: Verify simulator demo end-to-end; spot-check hardware if available**

- [ ] **Step 5: Commit** `feat: cursors, connection UX, and platform docs`

---

### Task 8 (optional): BitLibBackend stub for Linux

**Files:**
- Create: `agent/src/nanoscope_agent/backends/bitlib.py`
- Create: `agent/tests/test_bitlib_optional.py` (skip if library missing)

Only if Task 4–6 leave a clear win for BitLib on Linux. Otherwise skip — YAGNI.

- [ ] **Step 1:** If pursuing: load BitLib via ctypes; implement `DeviceBackend`; skip tests when `.so` absent
- [ ] **Step 2:** Commit or explicitly note “skipped” in README

---

## Self-review checklist (author)

- Spec coverage: Scope, Logic, Wave, MIXED, concurrent gen, protocol-first Mac, simulator CI, Docker UI, platform priority, Pi Zero by-design — mapped to tasks 1–7.
- BitLib optional deferred to Task 8.
- Review Focus cases pinned into Tasks 2, 3, 4, 6, 7.
- Types consistent: `CaptureConfig` / `Frame` / `GeneratorConfig` / `DeviceBackend` from Task 1 reused throughout.
