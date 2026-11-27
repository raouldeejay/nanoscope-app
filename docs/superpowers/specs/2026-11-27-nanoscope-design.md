# Nanoscope — Design Spec

**Date:** 2026-11-27  
**Status:** Approved  
**Product:** Modern web-based virtual instruments for BitScope Nano (BS10)

---

## Intent

Replace the aging BitScope DSO desktop app for day-to-day use of a BitScope Nano with a modern browser UI and a small host-side capture agent. V1 covers the three core instruments people actually use: oscilloscope (including mixed analog+logic), logic analyzer, and waveform generator.

## Why

The existing BitScope DSO (especially 2.x) no longer runs reliably on modern 64-bit hosts — the primary reason for this project. We need a maintainable, cross-platform replacement with the same probe-driven measurement workflow on this Mac, then Debian/Raspberry Pi Linux, using web technology and Docker where it helps — without fighting USB-in-Docker on macOS. Windows is last (native or WSL).

## Goals

- Connect to a BitScope Nano (BS10) over USB using a **maintainable host stack that works on modern 64-bit macOS**, not a dead 32-bit vendor app.
- Provide three virtual instruments for v1:
  1. **Scope** — CH-A / CH-B analog capture, channel enable/range/offset/scale, probe attenuation, timebase, edge/level trigger, cursors (time + voltage), live update.
  2. **Logic** — up to 8 digital channels, timing view, logic/state trigger, cursors for timing.
  3. **Wave** — enable and configure the Nano’s built-in waveform generator (function, frequency, amplitude, offset, symmetry as hardware allows). Generator may run **while Scope/Logic are capturing** so WavePort can be monitored on an analog input without leaving those instruments. The Wave screen is the dedicated generator UX; Scope/Logic keep a compact generator panel when gen is active.
- **MIXED** capture: analog + logic in one frame (DSO MIXED-style), available from the Scope/Logic workflow rather than as a fourth product mode.
- Platform priority for v1:
  1. **macOS Intel** — primary; verified before v1.
  2. **Linux** — Debian-family and Raspberry Pi, including **32-bit armhf** for Raspberry Pi Zero W; second priority.
  3. **Windows** — last; native or via WSL acceptable; docs + best effort, not a v1 blocker.
- Modern single-page web UI; Docker used to package/run the web stack consistently.
- Live waveform streaming at interactive rates (target ~10–30 display frames/s when the device and USB allow).

## Non-goals (v1)

- Full BitScope DSO feature parity (BAND/SCAN/CHOP/ALT instruments, phosphor persistence, XY plots, spectrum analyzer UI, DDR recorder, Act-On-Touch gesture clone, probe-file editor UI).
- Logic *pattern* generator (LPG) — Nano hardware does not support it; waveform generator (VSR) only.
- Multi-BitScope / remote Ethernet BitScopes as a first-class product (USB Nano first).
- Protocol decode UI (UART/SPI/I2C) — may use BitLib later; not required for v1.
- Mobile-first / touch-optimized layout (desktop browser is the target).
- Cloud hosting or multi-user auth.

## Anti-goals

- Putting USB access inside Docker on macOS as the only supported path (unreliable with Docker Desktop).
- Depending on abandoned vendor GUI/BitLib binaries for the Mac-first path.
- A UI so dense it recreates every DSO panel on day one at the expense of usable core instruments.

## Constraints

- **Hardware:** BitScope Nano / BS10U — 2 analog + 8 logic, ~20 MS/s analog / 40 MS/s logic, 12 kS buffer, USB 2.0 (FTDI serial), waveform generator 2 Hz–100 kHz (sine/ramp/step/exponent/loadable per Nano specs).
- **Driver stack (revised):** Do **not** treat BitLib as the sole Mac foundation.
  - Official BitLib packages on the current download page: Linux amd64/i386, Windows 64/32, Pi **armhf** — **no Mac library package listed**. Last meaningful vendor releases ~2019–2020.
  - DSO 2.x is 32-bit (broken on modern macOS). DSO 3.0 is a 64-bit pre-release (~2019), unproven on Sequoia.
  - **Primary path:** pure-Python (or similar) **serial Atomic Bytecode protocol** backend over the Nano’s FTDI port — works on modern 64-bit macOS/Linux/Windows without vendor binaries. Prior art: ScopeThing (BS05-focused); BitScope published host-interface / programmers’ docs; sigrok BS10 still “planned,” not usable.
  - **Optional path:** BitLib backend where packages exist and still load (esp. Linux amd64 / armhf) behind the same `DeviceBackend` interface.
- **32-bit / Pi Zero W:** Zero W is ARMv6/`armhf`, ~512 MB RAM, single-core. Design must keep the **agent runnable as a native 32-bit Linux process** — preferably the protocol backend (no BitLib required); BitLib armhf remains optional. Not aarch64-only, not Docker-required on-device. Prefer pure-Python + pyserial; avoid hard deps that only ship modern aarch64/x86_64 wheels. UI as prebuilt static assets.
- **Split deployment (recommended on Zero W):** agent on the Pi (USB local); browser on a laptop/desktop on the LAN. Optional: bind agent beyond localhost behind an explicit flag (default remains `127.0.0.1`). Docker Compose is for Mac/dev and stronger hosts — **not** expected on Pi Zero W.
- **USB access:** Must run on the host OS. Agent binds to localhost by default.
- **Waveform generator:** Implement via protocol/registers for BS10 where documented; BitLib/BitGenLib only if optional backend is used. Confirmed in an early hardware spike.
- **Repo:** Greenfield (`nanoscope-app`); no existing code.

---

## Approaches considered

### 1. Host agent + web UI (chosen)

Native host process owns USB (protocol backend primary) and exposes an API. Browser UI (served via Docker Compose) talks to the agent over localhost HTTP/WebSocket.

- **Pros:** Reliable USB on Mac/Win/Linux without vendor Mac binaries; Docker for the UI; clear security boundary.
- **Cons:** Two processes to start; protocol backend must be validated on real BS10 hardware.

### 2. Docker-first everywhere

BitLib inside the container with USB device passthrough.

- **Pros:** Single container story on Linux labs.
- **Cons:** Poor/unreliable on macOS Docker Desktop; Windows varies. Rejected as primary path.

### 3. Tauri/Electron desktop shell

Same web UI packaged as a desktop app with BitLib in-process.

- **Pros:** One installer; closer to classic DSO.
- **Cons:** Weaker Docker preference; heavier packaging. Deferred; architecture should not block a later shell if desired.

---

## Architecture

```
┌─────────────────────┐     WebSocket / REST      ┌──────────────────────────┐
│  Browser (UI)       │◄─────────────────────────►│  Web gateway (Docker)     │
│  React + canvas/WebGL│                           │  nginx or Vite preview    │
└─────────────────────┘                           │  optional: API reverse    │
                                                   │  proxy to host agent      │
                                                   └────────────┬─────────────┘
                                                                │ localhost
                                                   ┌────────────▼─────────────┐
                                                   │  Host agent (native)     │
                                                   │  Python FastAPI agent    │
                                                   │  Protocol/BitLib/Sim     │
                                                   └────────────┬─────────────┘
                                                                │ USB serial
                                                   ┌────────────▼─────────────┐
                                                   │  BitScope Nano (BS10)    │
                                                   └──────────────────────────┘
```

### Host agent

- Discovers/opens the Nano via a pluggable **`DeviceBackend`**:
  1. **`ProtocolBackend` (primary)** — FTDI serial + BitScope Atomic Bytecode / VM register programming (Mac-first, also Linux/Windows).
  2. **`BitLibBackend` (optional)** — when BitLib is installed and loads (Linux focus).
  3. **`SimulatorBackend` (CI/demo)** — synthetic frames; no hardware or BitLib.
- Exposes a versioned JSON API + binary-friendly WebSocket frames for sample data.
- Owns the capture state machine: configure → trace → acquire → stream (backend-agnostic).
- Generator controls go through the same backend interface (protocol registers first).
- Listens on `127.0.0.1` only by default.
- Capture loop and generator control are concurrent: changing generator parameters must not require stopping an active Scope/Logic capture.

### Web UI

- Instrument switcher: **Scope | Logic | Wave** (Scope and Logic share MIXED when both channel types enabled).
- Main display: time-domain traces (analog as polylines; logic as digital lanes).
- Side/bottom controls: channels, timebase, trigger, capture run/stop/single, generator panel.
- Measurements: X/Y cursors; basic derived readouts (Δt, 1/Δt, ΔV, Vpp on focused channel).
- Visual direction: dark instrument aesthetic (scopes are used in labs); expressive typography; live traces as the hero — not a marketing landing page. Prefer canvas or WebGL for waveform drawing performance.

### Docker

- `docker compose` runs the static/SPA frontend (and optionally a thin gateway).
- Compose docs document how to point the UI at the host agent (`host.docker.internal` / published port).
- Agent is **not** required to run in Docker on macOS/Windows/Pi; Linux USB-passthrough compose profile is optional and documented as experimental. Pi Zero W uses native agent + static UI (or remote browser), not Compose.

### Data flow (capture)

1. UI sends instrument config (mode, channels, rate, size/time, trigger, generator).
2. Agent maps config → `DeviceBackend.configure(...)` (protocol VM setup or BitLib calls).
3. Agent runs backend capture: start trace → wait/poll → read channel buffers.
4. Agent publishes frames: `{ t0, dt, channels: [{ id, kind, samples }] }` over WebSocket.
5. UI renders and updates cursors/measurements client-side.

---

## V1 feature detail

### Scope

- Channels CH-A, CH-B: enable, vertical scale, input range (as reported by the backend), offset, probe attenuation (1× / 10× / … so cursor voltages match the probe).
- Timebase / sample rate / capture size within Nano limits.
- Trigger: source channel, rising/falling (and level), auto/normal/single as the backend supports.
- Run / Stop / Single.
- Cursors: two time, two voltage; Δ readouts.
- Compact generator status/controls remain available while capturing.

### Logic

- Channels D0–D7: enable, lane display.
- Timing analyzer view synchronized to the same timebase when MIXED.
- Logic trigger: combinatorial/mask style if the backend supports it; otherwise edge on a selected digital channel as minimum.
- Cursors for timing measurements.
- Compact generator status/controls remain available while capturing.

### Wave (generator)

- On/off; may stay enabled across Scope/Logic instrument switches.
- Wave function: sine, ramp, step, exponent (and loadable if spike confirms API).
- Frequency, amplitude, offset, symmetry (where supported).
- UI shows a preview of the programmed function; live verification via scope when the user loops WavePort to an analog input (documented, not automated).

### Connection UX

- Status: disconnected / connecting / ready / capturing / error.
- Device ID/name from the backend when open.
- Clear error if serial port missing, busy, or device unplugged.
- One-click “use simulator” for demos without hardware.

---

## Tech stack (builder defaults)

| Layer | Choice | Reason |
|-------|--------|--------|
| Agent language | Python 3.11+ | Protocol backend + FastAPI; optional ctypes/cffi BitLib later |
| Serial I/O | pyserial | FTDI CDC/serial on all platforms |
| Agent HTTP | FastAPI + uvicorn | Typed API, WebSockets, easy local install |
| UI | TypeScript + React + Vite | Modern SPA, good canvas ecosystem |
| Waveform draw | Canvas 2D first; WebGL if needed | Enough for 12 kS × few channels |
| Packaging UI | Docker Compose | Consistent web serve on stronger hosts |
| Agent packaging | `uv`/`pip`; no vendor binary required for Mac path | USB must be native |
| Tests | pytest (simulator + protocol unit tests); Vitest + Playwright smoke (UI) | CI without hardware |

Protocol register maps and BS10-specific modes are confirmed in the hardware spike; BitLib remains optional documentation, not a Mac install prerequisite.

---

## Repo layout (proposed)

```
nanoscope-app/
  docs/superpowers/specs/     # this design
  docs/superpowers/plans/     # implementation plan
  agent/                      # Python host agent
  web/                        # React UI
  docker-compose.yml
  README.md                   # run on macOS/Linux/Windows
```

---

## Phasing

1. **Spike (blocking):** Plug in Nano on this Mac; open FTDI serial; prove Atomic Bytecode identify + one analog capture without BitLib. Map generator registers if possible. Optionally attempt BitLib/DSO 3.0 only as a comparison, not a dependency.
2. **Agent MVP:** `SimulatorBackend` + REST/WS config and frame stream; `DeviceBackend` interface locked.
3. **UI MVP:** Scope view + run/stop against simulator.
4. **Protocol hardware path:** Scope + Logic + MIXED via `ProtocolBackend` on macOS Intel.
5. **Wave:** generator via protocol; concurrent with capture.
6. **Optional BitLibBackend** on Linux if useful; otherwise skip.
7. **Polish:** cursors, measurements, connection UX, Docker Compose, Debian/raspi + Windows/WSL docs.

## Success criteria (v1)

- With Nano plugged in on **macOS Intel (Sequoia+)**: live CH-A/CH-B and logic lanes via **protocol backend** (no BitLib required); trigger; timebase/scale from the browser; generator can run during capture.
- Without hardware: full UI demo via synthetic simulator.
- **Linux (Debian/raspi):** protocol agent path verified when hardware is available. **Pi Zero W / armhf:** supported by design but **not a v1 must-pass**.
- **Windows:** install notes (native and/or WSL); not a v1 release blocker.
- BitLib is **not** required for Mac success.

## Decisions locked in conversation

| Topic | Decision |
|-------|----------|
| Architecture | Host agent + Docker web UI (Docker optional; not for Pi Zero W) |
| Device access | **Protocol-first** (serial bytecode) on Mac; BitLib optional on Linux |
| Why | Old DSO/32-bit stack dead on modern hosts — replace, don’t wrap |
| V1 instruments | Scope (+ MIXED), Logic, Wave |
| Generator vs capture | Concurrent — generate while capturing |
| Platforms | Mac Intel → Linux Debian/raspi (incl. armhf / Zero W by design) → Windows/WSL last |
| Simulator (builder call) | Synthetic default for CI/demo |
| Probe attenuation (builder call) | In v1 channel model (1×/10×/…) |
| Pi Zero W | Supported by design; not a v1 must-verify |

## Risks

| Risk | Mitigation |
|------|------------|
| BitLib missing/broken on modern macOS | **Protocol-first backend**; BitLib optional on Linux only |
| BS10 protocol differs from published / ScopeThing (BS05) docs | Early Mac spike with real Nano; adjust register map before UI polish |
| Waveform generator undocumented for BS10 over raw protocol | Spike; degrade to “gen unsupported” clearly rather than block scope/logic |
| USB exclusive lock if old DSO somehow open | Busy error; document close other apps |
| Frame rate limited by USB/buffer | Adaptive rate; don’t block UI thread |

## Left to the builder

- Exact WS binary vs JSON sample encoding.
- Canvas vs WebGL threshold.
- BS10 protocol register map details for MIXED/LOGIC/WAVE (from spike).
- CI matrix details.
- Optional Linux USB-passthrough compose profile.

---

## References

- [BitScope DSO User Guide](https://docs.bitscope.com/dso/)
- [BitScope Library User Guide](https://docs.bitscope.com/library/) / [UZWFJ5CE](https://docs.bitscope.com/UZWFJ5CE/)
- [BitScope Host Interface / Atomic Bytecode](https://www.bitscope.com/design/?p=interface)
- [BitScope programmers’ manual](http://bitscope.com/design/manual/)
- [ScopeThing (pure Python, BS05)](https://github.com/jonathanhogg/scopething/)
- [sigrok BitScope BS10 (planned)](https://www.sigrok.org/wiki/BitScope_BS10)
- BitScope Nano / BS10 specifications (2 analog + 8 logic, VSR waveform generator, no LPG)
