# Nanoscope — Cross-Platform Single Package

**Date:** 2026-11-28  
**Status:** Approved  
**Parent:** `2026-11-27-nanoscope-design.md`  
**Depends on:** acceptable Scope/Logic functionality (at least Scope UX Phases 1–2 proposed in `2026-11-27-scope-ux-streaming-design.md`)

---

## Intent

When instruments are good enough for daily use, ship **one installable product per OS** so users do not run `uv` / `npm` / two terminals. Same product story on **macOS**, **Raspberry Pi / Debian Linux** (including armhf by design), and **Windows**.

## Why

Dev bootstrap (`scripts/bootstrap.sh` + agent + Vite) is fine for building. End users (and future-you on another machine) need double-click / one command that starts USB capture and the UI.

## Goals

- One **launcher** per target OS that starts the host agent and presents the UI.
- USB stays **native on the host** (protocol backend / pyserial) — never required inside Docker.
- Same built web assets everywhere; no per-OS UI rewrite.
- Pi Zero W / armhf remains runnable without Docker (agent local; UI local browser or remote).
- Clear “simulator mode” still available without hardware.

## Non-goals

- One identical binary that runs on Mac + Pi + Windows.
- Docker-as-the-only install path (rejected earlier for Mac USB and Pi Zero).
- BitLib inside the bundle (protocol-first remains primary).
- Code-signing / notarization / Store submission in the first bundle pass (document as follow-up).
- Shipping packaging **before** display scale + snappier frames feel acceptable.

## Constraints

- Agent must bind localhost by default; optional LAN bind remains an explicit flag (Pi remote-browser case).
- Keep pure-Python deps that have armhf / 32-bit paths where possible; avoid wheels that are x86_64/aarch64-only if Zero W matters.
- Architecture already deferred Tauri/Electron; any shell must wrap the existing agent + UI, not replace the protocol stack.

## Approaches considered

| Approach | What it is | Trade-off |
|----------|------------|-----------|
| **A — Agent serves UI + OS launcher** | Freeze or ship agent; it serves `web/dist` on localhost and opens the default browser (or prints the URL). Thin `.command` / `.desktop` / `.bat` or a small native stub. | Simplest cross-OS story; works on Pi Zero; slightly less “app-like.” |
| **B — Tauri (or Electron) desktop shell** | One window embeds the UI; shell spawns/embeds the agent for USB. | Best Mac/Win feel; heavier; armhf/Zero W painful or unsupported. |
| **C — Docker-only product** | Compose brings UI (+ maybe agent). | Fails Mac USB and Pi Zero; already rejected as primary. |

**Chosen: A first, B optional later on desktop OS.**  
Reason: one core packaging path that covers Mac / Pi / Windows without blocking Zero W; Tauri can wrap the same agent+assets on Mac/Win/Linux amd64 when we want a single window. User asked to proceed after feasibility check; this matches deferred design note and platform priority.

## Design

### Gate (when to build)

Start packaging only after:

1. Scope display controls usable (shared V/div multipliers / presets / one-shot Auto as display scale — tracked with Scope UX Phase 1).
2. Frame capture refresh acceptably snappy on Mac + simulator (Scope UX Phase 2 targets).
3. MIXED / logic lanes still work; no serial echo desync soak regressions.

Streaming (Phase 3) and hex/bin bus table are **not** packaging blockers.

### Bundle contents (all OS)

- Host agent (protocol + simulator backends).
- Prebuilt static UI (`web` production build).
- Agent serves UI (or ships beside a tiny static file server on the same port strategy — builder choice) so one process owns localhost.
- Launcher entrypoint: `nanoscope` / `Nanoscope.app` / Start Menu shortcut.
- README snippet: Simulator vs Nano USB; close other BitScope apps; FTDI device notes.

### Per-OS deliverables

| OS | First deliverable | Notes |
|----|-------------------|--------|
| **macOS** | Launcher app or signed-ish zip: starts agent, opens browser to UI | Intel primary; Apple Silicon when tested |
| **Linux / Raspberry Pi** | `.tar.gz` or `.deb` with agent + assets + `.desktop` | armhf Zero W: browser local or remote; no Docker required |
| **Windows** | Zip or installer: agent exe + assets + shortcut | Native first; WSL documented as alternate |

**Release order (builder call):** first packaging release gates on **macOS Intel**. Linux amd64 next; Windows zip after that. **Pi armhf / Zero W** stays supported-by-design and in the same artifact family, but does **not** block “packaging done.” Matches parent platform priority.

### Runtime sketch

```
[Launcher]
    → start nanoscope-agent (--serve-ui, static dir bundled)
    → open http://127.0.0.1:<port>/  (browser or later Tauri webview)
    → USB via ProtocolBackend on host
```

### Lifecycle (decided)

- Closing the **browser tab/window** (last UI client gone) **shuts down the agent**.
- Mechanism: UI opens a control WebSocket (or reuses the frames socket) on load; on `beforeunload` / disconnect of the last client, agent exits when started in bundled/`--app` mode. Dev mode (`uv run nanoscope-agent` without `--app`) keeps today’s behaviour (agent stays up after refresh/disconnect) so contributors are not kicked on every reload.
- Double-start while an app-mode agent is already bound → clear error / reuse message; do not silently orphan processes.

### Optional Phase B (desktop shell)

- Tauri window loads the same UI origin; lifecycle starts/stops agent.
- Ship only where WebView is solid (macOS, Windows, Linux x64). Pi Zero stays on Approach A.

## Anti-goals

- Packaging that only works if Docker Desktop is installed.
- Requiring system-wide Python/Node installs for end users.
- Claiming Windows/Pi Zero verified before hardware soak exists.

## Left to the builder

- Exact freeze tool (PyInstaller, PyOxidizer, uv-based zipapp, etc.).
- Whether UI is served by FastAPI/Starlette static mount vs sidecar.
- Version numbering / release artifact names in CI.
- Code signing when we care about Gatekeeper / SmartScreen.

## Success looks like

- On a clean Mac: download → launch → Simulator works without `uv`/`npm`.
- Same artifact family on Pi (agent + UI) with Nano on USB or simulator.
- Windows zip/installer starts agent + UI without a separate Node install.
- Dev path (`bootstrap.sh` + two processes) remains for contributors.

---

## Approval

Approved 2026-11-28. Lifecycle: browser close → agent exit in app mode. Proceed to implementation plan; first shippable slice may land before full Scope UX gate if it unblocks local one-command runs, with full per-OS artifacts still gated on acceptable instrument UX.
