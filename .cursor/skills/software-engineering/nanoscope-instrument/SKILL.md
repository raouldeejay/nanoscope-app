---
name: nanoscope-instrument
description: >-
  Nanoscope / BitScope Nano (BS10) domain rules. Use when changing capture,
  stream, record, trigger, logic analyzer, timebase, protocol USB, or when
  discussing Frame vs Stream continuity or sample rates.
---

# Nanoscope instrument domain

## Two acquisition modes (do not conflate)

| Mode | Mechanism | Rate / depth | Gaps |
|------|-----------|--------------|------|
| **Frame (`D`)** | Fill ~12 kS buffer, dump | Up to ~20/40 MS/s per frame | Soft “Stream” = repeat `D` → **gaps** |
| **VM stream (`T`)** | Continuous to host | ≤~500 kS/s (Nano); Micro ~200 kS/s | Near-gapless if link keeps up |

Soft Stream in the UI is **not** VM `T` until that path ships. Say so in UI copy and docs.

## Display vs acquisition

- **Size / Rate** — hardware (or soft) capture buffer.
- **s/div, V/div, offset** — display scale; map time with absolute `viewTimeWindow`, not stretch-to-fit when zoomed out.
- Stream may **cap Size** for FPS; Frame keeps user Size. Don’t silently leave the user believing Size always equals timeline length.

## Safety / correctness hotspots

- After FTDI echo **reset recovery**, force full register reprogram (`_trace_armed = false`).
- Stop **recorder** on device close/open; clear recording when the session subscribe ends.
- Trigger UI must not pretend to control hardware until registers are mapped.
- Prefer logic-only / small Size for live FPS; full Size for fidelity singles.

## Tests

- Protocol: FakeLink + multi-frame status replies.
- Recorder / REST: don’t assume TestClient keeps background tasks across requests.
- Prefer pytest in `agent/`; Vitest for `web/src/*` math and components.
