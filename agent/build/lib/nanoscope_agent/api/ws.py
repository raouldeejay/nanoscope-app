from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()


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
        # Last client disconnect stops capture (v1 policy).
        if session.state == "running" and not session._subscribers:
            await session.stop()
