# Scope UX Phase 1–2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usable display V/div (×½/×2/Auto + wheel) with cursors on the plot, then snappier protocol frame dumps.

**Architecture:** Pure client display scale helpers + Timebase/WaveformCanvas updates; agent drain/timeout trim with unit tests unchanged for protocol correctness.

**Tech Stack:** React/Vite, existing instrumentStore, BS10 protocol backend

**Spec:** `docs/superpowers/specs/2026-11-27-scope-ux-streaming-design.md`

## Global Constraints

- V/div is display-only; hardware converter stays ~5.2 V.
- Shared V/div for all analog channels.
- No commits unless user asks.
- Phase 3 streaming out of this plan.

## Review Focus

- Auto on empty/flat frame → sensible mid preset, no NaN/0.
- ×½ at bottom of ladder and ×2 at top clamp, no zero/negative.
- Wheel on canvas does not scroll the page.
- Snappier drains still pass protocol unit tests / FakeLink capture.

---

### Task 1: Display scale helpers

**Files:** Create `web/src/displayScale.ts`, `web/src/displayScale.test.ts`

- [ ] `VDIV_PRESETS`, `clampVoltsPerDiv`, `multiplyVoltsPerDiv(v, factor)`, `autoVoltsPerDiv(samples, divsY=8, fill=0.75)`
- [ ] Tests: multiply snaps/clamps; auto from ±1 Vpp → 0.5 V/div-ish; empty → default 1

### Task 2: Timebase ×½ ×2 Auto + slider

**Files:** Modify `TimebasePanel.tsx`, `styles.css`; optional `SliderField.tsx`

- [ ] V/div row: range slider + number + ×½ ×2 Auto (Auto uses store `frame` analog samples)

### Task 3: Canvas wheel + cursor lines

**Files:** Modify `WaveformCanvas.tsx` (+ props for cursors / onVoltsPerDiv)

- [ ] Draw T1/T2/V1/V2 from store cursors
- [ ] Wheel adjusts V/div via `multiplyVoltsPerDiv`
- [ ] Basic drag on nearest cursor (optional if time; at least draw)

### Task 4: Snappier protocol drains

**Files:** Modify `bs10.py`; keep `test_bs10_protocol.py` green

- [ ] Post-dump `drain(0.05)` → `0.02`; pre-trace `0.02` → `0.01`; timeout pad `0.05` → `0.02`
- [ ] `uv run pytest` green
