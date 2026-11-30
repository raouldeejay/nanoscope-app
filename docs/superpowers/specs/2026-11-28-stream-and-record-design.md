# Nanoscope — Live Stream + Uninterrupted Record

**Date:** 2026-11-28  
**Status:** Approved (2026-11-28)  
**Parent:** `2026-11-27-scope-ux-streaming-design.md` (Phase 3) + logic analysis needs  
**Depends on:** Stable frame capture (Phases 1–2 already landed)

---

## Intent

Deliver **(2) live continuous-feeling capture** and **(3) uninterrupted host-side recording** for scope and especially **logic analysis**, without pretending the Nano’s ~12 k on-device buffer is a deep LA memory.

## Why

Frame **Run** still has dump gaps. Playback only scrubs one buffer. Logic work needs long, gap-aware timelines on the host (disk/RAM), not bigger Size linked to Play speed.

## Goals

1. **Stream mode (live)**  
   - UI: **Frame | Stream** toggle on Scope (and Logic).  
   - Continuous updating display (rolling window at current s/div).  
   - Stop / Disconnect tear down cleanly.  
   - Simulator streams at ~20–30 Hz without hardware.

2. **Record (uninterrupted on the host)**  
   - **Record** arm while Frame-Run or Stream is active.  
   - Agent appends every published frame/chunk to a session file on the host.  
   - Stop recording without necessarily stopping capture.  
   - Export usable for logic analysis (timestamped digital + optional analog).

3. **Honest limits**  
   - Surface USB/rate warnings; never claim gapless silicon memory beyond device buffer.  
   - Recording timestamps use monotonic capture timeline (`t0` / cumulative sample index × `dt`).

## Non-goals

- Deep LA with seconds of samples **only** in Nano RAM.  
- Full UART/SPI/I²C protocol decode UI (still deferred).  
- Auto-linking Size to playback speed.  
- Perfect BitScope VM `T` stream parity on day one if soft-stream ships first.

## Approaches considered

| Approach | Live feel | Long logic capture | Risk |
|----------|-----------|--------------------|------|
| **A — Soft stream** = fast frame loop + small Size + host ring UI | Good | Record fills gaps in the file with timestamps (gaps visible) | Low — builds on current path |
| **B — Protocol VM stream** (`T` / stream dump) | Best if stable | Same record layer | Higher FTDI desync risk |
| **C — Record only** (no stream UI) | Weak live feel | Strong | Incomplete vs ask |

**Chosen: A then B, with Record as a shared layer from the start.**  
- Ship **Record** against today’s continuous frame publisher immediately.  
- Ship **Stream UI** as soft-stream (aggressive frame cadence + rolling view); add protocol stream behind the same API when soak-tested.  
- User asked for both live stream and uninterrupted record — Record must not wait on perfect VM streaming.

## Design

### Capture modes

```
Frame  — current one-shot / Run loop (default)
Stream — continuous publish; UI rolls; Size = visible window hint (soft) or protocol stream
Record — orthogonal: on/off sink that writes whatever the session publishes
```

### Agent

**Stream (soft, v1)**  
- `POST /capture/stream/start` with `CaptureConfig` (prefer modest `capture_size` for cadence).  
- Reuse capture session loop; mark `mode: "stream"` in status.  
- Simulator: phase-continuous chunks at ~25 Hz.  
- `POST /capture/stream/stop` (or unified Stop).

**Protocol stream (v1.1)**  
- Map VM stream registers/commands behind the same start/stop; fallback to soft-stream on error.

**Record**  
- `POST /capture/record/start` → `{ path, format }`  
- `POST /capture/record/stop` → `{ path, bytes, frames, duration_s, gaps }`  
- Default dir: OS temp or `~/Documents/nanoscope-recordings/` (builder choice; document).  
- Format v1: **JSONL** one object per frame:
  ```json
  {"t0":..., "dt":..., "seq":0, "channels":[{"id":"D0","kind":"logic","samples":[0,1,...]}]}
  ```
- Optional later: binary + VCD export for logic.  
- Recorder subscribes to the same frame bus as WebSocket clients (no double-capture).

### UI

- Scope/Logic: **Frame | Stream** toggle; **Record** button (idle / recording / stopped+path).  
- Stream: rolling view uses latest chunk; s/div still display zoom; playback scrub applies to last frozen buffer when Stream stopped.  
- Record indicator + download/open path message when stopped.  
- Channel enable still re-applies capture while running.

### Logic analysis path

1. Enable D0–D7 (or subset), Stream or Frame-Run, **Record**.  
2. Stop Record → JSONL on host with continuous `seq` and per-frame `t0`/`dt`.  
3. Analyse offline (scripts / future viewer). Gaps between frames are detectable via `t0` jumps vs `len(samples)*dt`.

## Success looks like

- Stream mode updates without manual one-shot stutter feel on simulator; usable on Nano at modest Size.  
- Record for ≥60 s logic at a supported rate writes a file; Stop returns path; file replays sample counts.  
- Frame mode unchanged as fallback.  
- No echo desync soak regression vs current protocol path.

## Phasing

1. **Record sink + UI** on existing Run frames (shippable alone).  
2. **Stream mode (soft)** + UI toggle + simulator.  
3. **Protocol stream** if soft-stream insufficient on hardware.  
4. Optional VCD/binary export.

## Left to the builder

- Exact record directory and filename scheme.  
- WS: reuse `/ws/frames` vs `/ws/stream`.  
- Soft-stream default Size / rate caps.  
- Whether Record auto-starts with Stream.

---

## Approval

Approved 2026-11-28. Proceed to implementation plan and build phases 1–2 (Record + soft Stream).
