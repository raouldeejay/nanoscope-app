# Stream + Record Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Checkbox steps for tracking.

**Goal:** Host-side JSONL recording of every published frame, plus soft Stream mode (continuous Run + UI toggle) for live continuity.

**Architecture:** `FrameRecorder` subscribes to `CaptureSession` like the WS client; REST start/stop/status. Soft stream reuses the session loop with `mode` on status; UI Frame|Stream + Record controls.

**Spec:** `docs/superpowers/specs/2026-11-28-stream-and-record-design.md`

## Global Constraints

- Do not commit unless user asks.
- Frame mode remains default; Record is orthogonal to Frame/Stream.
- Last WS disconnect must not stop capture while recording.
- Soft stream first (no VM `T` requirement in this plan).

---

### Task 1: FrameRecorder + API

**Files:** Create `agent/src/nanoscope_agent/capture/recorder.py`; Modify `rest.py`, `main.py`, `ws.py`; Test `agent/tests/test_recorder.py`

- [x] Recorder writes JSONL `{t0,dt,seq,channels}` per frame
- [x] `POST /capture/record/start`, `/stop`, `GET /capture/record/status`
- [x] WS last-client stop skipped when `app.state.recorder.recording`

### Task 2: Soft stream API flag

**Files:** Modify `session.py`, `rest.py`; Test status includes `mode`

- [x] `POST /capture/stream/start` → same loop, status `mode: "stream"`
- [x] `POST /capture/start` → `mode: "frame"`
- [x] Simulator path unchanged functionally

### Task 3: Web client + UI

**Files:** `client.ts`, `instrumentStore`, Scope/Logic pages, `RecordPanel.tsx`

- [x] Record start/stop/status
- [x] Frame|Stream toggle; Stream uses stream/start
- [x] Show record path when stopped
