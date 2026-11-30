# Cross-Platform Bundle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a one-command app mode where the agent serves the built UI, opens the browser, and exits when the last browser client disconnects — portable foundation for Mac / Linux / Windows launchers.

**Architecture:** Extend the existing FastAPI agent with `--app` (exit on last UI client) and `--serve-ui DIR` (static mount). A persistent `/ws/ui` WebSocket tracks UI presence separately from capture `/ws/frames`. Launch scripts build the web UI into a known static dir and start the agent in app mode. Full PyInstaller/Tauri freeze is deferred; this slice removes the two-terminal Node/Vite requirement for end-user runs.

**Tech Stack:** FastAPI `StaticFiles`, uvicorn, existing React/Vite build, shell/batch launchers

**Spec:** `docs/superpowers/specs/2026-11-28-cross-platform-bundle-design.md`

## Global Constraints

- Default bind remains `127.0.0.1`; LAN only via existing `allow_lan` / flag.
- Dev mode without `--app` must keep agent alive after browser refresh/disconnect.
- `--app` mode: last `/ws/ui` client gone (after short grace) → process exit.
- USB stays native on host; no Docker required for this path.
- No new system-wide Python/Node installs; use project `.venv` / bundled assets.
- Do not commit unless the user explicitly asks (repo preference).

## Review Focus

- Refresh in `--app` mode briefly drops `/ws/ui` → must not exit (grace ≥ frames grace).
- Two tabs: closing one must not kill agent while the other holds `/ws/ui`.
- Missing static dir with `--serve-ui` → clear startup error, not empty 404-only app.
- Port already in use → clear error, no orphan second agent.
- Dev `npm run dev` path unchanged (Vite proxy still works; no forced `/ws/ui` shutdown).

## File map

| File | Responsibility |
|------|----------------|
| `agent/src/nanoscope_agent/config.py` | `app_mode`, `ui_static_dir` settings |
| `agent/src/nanoscope_agent/app_lifecycle.py` | UI client registry + shutdown trigger |
| `agent/src/nanoscope_agent/api/ws.py` | `/ws/ui` endpoint |
| `agent/src/nanoscope_agent/main.py` | CLI flags, static mount, open browser, exit hook |
| `agent/tests/test_app_mode.py` | App-mode / static / ui-ws tests |
| `web/src/appPresence.ts` | Connect `/ws/ui` for app presence |
| `web/src/main.tsx` | Start presence on boot |
| `scripts/build-ui.sh` | `npm run build` → `agent/ui_dist` |
| `scripts/run-app.sh` | Build (if needed) + `nanoscope-agent --app --serve-ui …` |
| `scripts/run-app.bat` | Windows equivalent |
| `README.md` | Document one-command app path |

---

### Task 1: App-mode UI presence + shutdown

**Files:**
- Create: `agent/src/nanoscope_agent/app_lifecycle.py`
- Modify: `agent/src/nanoscope_agent/config.py`
- Modify: `agent/src/nanoscope_agent/api/ws.py`
- Modify: `agent/src/nanoscope_agent/main.py`
- Test: `agent/tests/test_app_mode.py`

**Interfaces:**
- Consumes: existing `create_app()`, uvicorn lifecycle
- Produces: `UiPresence(app_mode: bool)` with `async def connect()` / `async def disconnect()` context; `client_count`; when `app_mode` and count hits 0 after grace `0.5s`, set `should_exit` Event. `GET /health` gains optional `"app_mode": bool`. WebSocket `GET /ws/ui` registers presence.

- [x] **Step 1: Write failing tests** in `agent/tests/test_app_mode.py`

```python
def test_health_reports_app_mode_false_by_default():
    ...
def test_ws_ui_increments_and_decrements_presence():
    # connect /ws/ui, assert count 1; disconnect; after grace in app_mode should_exit set
def test_ws_ui_no_exit_when_not_app_mode():
    # disconnect must not set should_exit
def test_two_ui_clients_one_disconnect_keeps_alive():
    ...
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd agent && uv run pytest tests/test_app_mode.py -q`

- [ ] **Step 3: Implement presence + `/ws/ui` + wire into `create_app(settings=None)`**

`AgentSettings.app_mode: bool = False`. Store `UiPresence` on `app.state.ui_presence`. Grace `0.5s` before exit signal.

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd agent && uv run pytest tests/test_app_mode.py -q`

- [ ] **Step 5: Commit only if user asked** — otherwise skip

---

### Task 2: Serve built UI from the agent

**Files:**
- Modify: `agent/src/nanoscope_agent/main.py`
- Modify: `agent/src/nanoscope_agent/config.py`
- Test: `agent/tests/test_app_mode.py` (extend)

**Interfaces:**
- Consumes: `AgentSettings.ui_static_dir: str | None`
- Produces: When dir set and exists, mount `StaticFiles(html=True)` at `/` **after** API routes (API paths take precedence). `create_app` raises `FileNotFoundError` if dir set but missing. CLI: `--serve-ui PATH`, `--app`, `--port`, `--allow-lan`.

- [ ] **Step 1: Write failing test** `test_serve_ui_index_html` — temp dir with `index.html` body `nanoscope-ui`; `GET /` returns 200 and body. `test_serve_ui_missing_dir_raises` on create_app.

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement static mount + argparse in `main()`**

- [ ] **Step 4: Run — expect PASS** (`uv run pytest tests/test_app_mode.py -q`)

---

### Task 3: Web UI presence socket

**Files:**
- Create: `web/src/appPresence.ts`
- Modify: `web/src/main.tsx`
- Test: `web/src/appPresence.test.ts`

**Interfaces:**
- Consumes: `location.host` like `connectFrames`
- Produces: `startAppPresence(): () => void` — opens `WebSocket` to `/ws/ui`, reconnects on unexpected close while page alive; cleanup closes socket. Call from `main.tsx` on boot.

- [ ] **Step 1: Failing Vitest** — `startAppPresence` constructs WebSocket URL ending in `/ws/ui` (mock WebSocket).

- [ ] **Step 2: `npm test` — expect FAIL**

- [ ] **Step 3: Implement + wire `main.tsx`**

- [ ] **Step 4: `npm test` — expect PASS**

---

### Task 4: Build + run-app launchers

**Files:**
- Create: `scripts/build-ui.sh`
- Create: `scripts/run-app.sh`
- Create: `scripts/run-app.bat`
- Modify: `README.md`
- Modify: `.gitignore` if needed for `agent/ui_dist/`

**Interfaces:**
- `scripts/build-ui.sh` → `web/dist` copied/synced to `agent/ui_dist`
- `scripts/run-app.sh` → ensure venv, build-ui if `index.html` missing or `--rebuild`, run `uv run nanoscope-agent --app --serve-ui ../agent/ui_dist` and open browser (agent may open via `webbrowser.open` when `--app`)
- `run-app.bat` same on Windows

- [ ] **Step 1: Add scripts + gitignore `agent/ui_dist/`**

- [ ] **Step 2: Run `scripts/build-ui.sh` — expect `agent/ui_dist/index.html` exists**

- [ ] **Step 3: Document in README under Usage: App mode (one command)**

- [ ] **Step 4: Smoke: start run-app briefly, curl `/` and `/health`, stop**

---

### Task 5: App main loop exit on presence loss

**Files:**
- Modify: `agent/src/nanoscope_agent/main.py`

**Interfaces:**
- When `--app`, after uvicorn starts, wait on `ui_presence.should_exit` then `os._exit` / graceful uvicorn shutdown. Open default browser to `http://127.0.0.1:port/` once listening. Without `--app`, behaviour unchanged.

- [ ] **Step 1: Unit/integration test or lightweight hook test that setting should_exit stops the server loop helper**

- [ ] **Step 2: Implement uvicorn + exit watcher + webbrowser**

- [ ] **Step 3: Full agent pytest suite green**

Run: `cd agent && uv run pytest -q`

---

## Spec coverage

| Spec item | Task |
|-----------|------|
| Agent serves UI | 2 |
| Launcher starts agent + UI | 4 |
| Browser close → agent exit (app mode) | 1, 3, 5 |
| Dev mode keeps agent up | 1 |
| Mac/Linux/Win launchers | 4 (shell/bat; freeze later) |
| Pi / LAN flag | existing `allow_lan`; document in README Task 4 |
| Tauri / PyInstaller | deferred (out of this plan) |
