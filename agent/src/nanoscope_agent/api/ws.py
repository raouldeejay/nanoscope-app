from __future__ import annotations

import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

# Allow a brief gap when the UI replaces an existing frame socket (re-Run)
# without treating the old close as "last client gone → stop capture".
_LAST_CLIENT_STOP_GRACE_S = 0.25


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
        # Last client disconnect stops capture (v1 policy), after a short grace
        # so a replace (close old → open new) does not cancel the session.
        if session.state == "running" and session.subscriber_count == 0:
            await asyncio.sleep(_LAST_CLIENT_STOP_GRACE_S)
            if session.state == "running" and session.subscriber_count == 0:
                await session.stop()
