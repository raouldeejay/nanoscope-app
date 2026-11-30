# Nanoscope — Scope UX, Snappy Frames & Streaming

**Date:** 2026-11-27  
**Status:** Approved (2026-11-28) — execute Phases 1–2 now; Phase 3 streaming next  
**Parent:** `2026-11-27-nanoscope-design.md`  
**Approach:** A — UI → snappier frames → VM streaming (sequential, each shippable)

---

## Intent

Make Scope feel like a usable instrument: interactive controls (mouse + modern inputs), faster frame refresh on the existing capture path, then optional continuous streaming over USB.

## Why

Frame-mode capture + sidebar number boxes feel slow and clunky. Users confuse sample rate with display refresh. Cursors and V/div exist but are hard to use and partly invisible on the plot.

## Goals

1. **Interactive Scope UI**
   - Rate, Size, V/div: linked **slider + number** (and sensible presets where helpful).
   - Cursors: T1/T2/V1/V2 as slider + number; **draw** time/voltage cursors on the waveform; **drag on plot** to move them.
   - Plot interaction: scroll-wheel or drag to adjust V/div and/or horizontal zoom (display-time span); click-drag for cursor placement where natural.
   - Keep existing Run/Stop, channels, connection bar.

2. **Snappier frame capture** (same `D`→dump path)
   - Cut unnecessary FTDI drain / auto-timeout padding while staying stable (no echo desync).
   - Target **≥10 display frames/s** on simulator; **≥5–10** on Nano at modest Size (e.g. ≤1024) when USB is free.
   - Show applied rate / clamp warnings without dominating the display.
   - Default Scope capture remains **analog-only** (logic opt-in).

3. **Streaming capture** (BitScope VM `T` / stream modes)
   - Agent: stream backend path that pushes rolling samples over WebSocket (new or extended frames channel).
   - UI: **Frame | Stream** mode toggle on Scope; Stream shows a continuously updating trace (rolling or strip).
   - Simulator: synthetic stream so UI works without hardware.
   - Protocol: map a supported stream trace mode for CHA (and logic later if cheap); document limits (link-bound rate, channel set).

## Non-goals

- Full DSO gesture clone (Act-On-Touch, phosphor, XY, spectrum).
- Hardware Wave generator mapping (still separate).
- Changing Docker/USB architecture.
- Perfect calibrated V/div tied to ConverterLo/Hi in this batch (V/div stays **display scale**; hardware range remains the existing ~5.2 V converter set unless a tiny follow-up fits).

## Success looks like

- Dragging cursors on the plot updates Δt / 1/Δt / ΔV live.
- Frame mode visibly snappier than today after reconnect.
- Stream mode stays updating without Run producing one-shot “stutters”; Stop ends the stream cleanly.
- No serial echo desync under prolonged Run/Stream on Mac FTDI.

## Design (Approach A)

### Phase 1 — Interactive UI (web-first)

- Shared **display** V/div (one scale for all analog traces): slider + number, **×½ / ×2** multipliers, **Auto** (one-shot from latest frame peak-to-peak → nearest preset so waveform fills ~6 of 8 divisions).
- Preset ladder (V/div): `0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10` (clamp; multipliers snap to nearest rung when useful).
- Shared `SliderField` (range + number, shared state) for Rate/Size/V/div where helpful.
- `WaveformCanvas`: draw T1/T2 vertical lines, V1/V2 horizontals; pointer handlers for drag (hit-test near cursor); wheel → V/div.
- Optional horizontal zoom as a display window into the frame (`viewStart`/`viewEnd` fractions) — does not change hardware Size.
- Measurements stay in `measurements.ts`; cursors remain fractions 0–1 for time.
- Probe attenuation stays separate from display V/div.

### Phase 2 — Snappier frames (agent)

- Profile `capture_frame` timings; shrink `drain(settle_s)` and timeout margin to the minimum that passes a multi-minute soak (no echo mismatch).
- Prefer Analog (mode 0) clock plans for audio–low-MHz rates; avoid Fast mode unless needed.
- Session loop: publish ASAP; optional adaptive Size suggestion in UI copy only (no auto-resize unless user opts in later).
- Keep recover-on-echo-mismatch reset.

### Phase 3 — Streaming

- **Agent API:** e.g. `POST /capture/stream/start` + existing or `/ws/stream` that sends compact binary or JSON chunks (`{t0, dt, samples}` or ring snapshots).
- **Protocol:** implement VM stream setup (`T` + stream trace mode + AnalogEnable) per BitScope VM docs; stop with cancel/`K` or stream stop command as documented.
- **Simulator:** emit frames at ~20–30 Hz from a continuous phase accumulator (already have sine-like signal).
- **UI:** mode toggle; Stream disables one-shot Size semantics (or Size = visible window); Stop/Disconnect tear down stream.
- **Fallback:** if protocol stream unsupported/errors, surface error and leave Frame mode working.

## Risks

| Risk | Mitigation |
|------|------------|
| Stream mode desyncs FTDI like early frame dumps | Dedicated start/stop; soak test; Frame remains default |
| Drag handlers fight canvas redraw | Pointer capture; rAF redraw; defer store patches |
| Timeout too aggressive → incomplete traces | Soak test before shipping Phase 2 numbers |

## Out of order / dependencies

- Phase 1 does not require agent changes (can ship against current API).
- Phase 2 is independent of Phase 1 but same milestone batch.
- Phase 3 builds on stable serial drain/reset from Phase 2.

---

## Approval

Approved 2026-11-28. Proceed with Phases 1–2; Phase 3 streaming in a following iteration.
