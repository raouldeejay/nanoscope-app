from __future__ import annotations

import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

# Allow a brief gap when the UI replaces an existing frame socket (re-Run)
# without treating the old close as "last client gone → stop capture".
_LAST_CLIENT_STOP_GRACE_S = 0.25


@router.websocket("/ws/ui")
async def ui_presence_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    presence = getattr(websocket.app.state, "ui_presence", None)
    if presence is None:
        await websocket.close(code=1011, reason="no ui presence")
        return
    await presence.connect()
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await presence.disconnect()


@router.websocket("/ws/frames")
async def frames_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    app = websocket.app
    session = app.state.session
    if session is None:
        await websocket.close(code=1011, reason="no capture session")
        return

    try:
        async for frame in session.subscribe():
            await websocket.send_json(frame.model_dump())
    except WebSocketDisconnect:
        pass
    finally:
        # Last UI client disconnect stops capture (v1 policy), after a short grace
        # so a replace (close old → open new) does not cancel the session.
        # Keep capturing if host-side recording is still subscribed/active.
        recorder = getattr(app.state, "recorder", None)
        recording = bool(getattr(recorder, "recording", False))
        if session.state == "running" and session.subscriber_count == 0 and not recording:
            await asyncio.sleep(_LAST_CLIENT_STOP_GRACE_S)
            still_recording = bool(getattr(getattr(app.state, "recorder", None), "recording", False))
            if (
                session.state == "running"
                and session.subscriber_count == 0
                and not still_recording
            ):
                await session.stop()
