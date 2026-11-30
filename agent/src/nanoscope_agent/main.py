from __future__ import annotations

import argparse
import asyncio
import threading
import webbrowser
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from nanoscope_agent.api.rest import router as rest_router
from nanoscope_agent.api.ws import router as ws_router
from nanoscope_agent.app_lifecycle import UiPresence
from nanoscope_agent.capture.recorder import FrameRecorder
from nanoscope_agent.config import AgentSettings, bind_host


def create_app(settings: AgentSettings | None = None) -> FastAPI:
    settings = settings or AgentSettings()
    app = FastAPI(title="Nanoscope Agent", version="0.1.0")
    app.state.backend = None
    app.state.session = None
    app.state.generator = None
    app.state.recorder = FrameRecorder()
    app.state.settings = settings
    app.state.ui_presence = UiPresence(app_mode=settings.app_mode)
    app.include_router(rest_router)
    app.include_router(ws_router)

    if settings.ui_static_dir:
        static_root = Path(settings.ui_static_dir)
        if not static_root.is_dir():
            raise FileNotFoundError(f"UI static dir not found: {static_root}")
        app.mount("/", StaticFiles(directory=str(static_root), html=True), name="ui")

    return app


def _parse_args(argv: list[str] | None = None) -> tuple[AgentSettings, bool]:
    parser = argparse.ArgumentParser(prog="nanoscope-agent")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--allow-lan", action="store_true")
    parser.add_argument(
        "--app",
        action="store_true",
        help="Exit when the last browser UI client disconnects",
    )
    parser.add_argument(
        "--serve-ui",
        metavar="DIR",
        default=None,
        help="Serve built web UI static files from DIR",
    )
    parser.add_argument(
        "--open-browser",
        action="store_true",
        help="Open the default browser to the UI (implied by --app)",
    )
    args = parser.parse_args(argv)
    return AgentSettings(
        host=args.host,
        port=args.port,
        allow_lan=args.allow_lan,
        app_mode=args.app,
        ui_static_dir=args.serve_ui,
    ), args.open_browser or args.app


def main(argv: list[str] | None = None) -> None:
    import uvicorn

    settings, open_browser = _parse_args(argv)
    app = create_app(settings=settings)
    host = bind_host(settings)
    config = uvicorn.Config(app, host=host, port=settings.port, reload=False, log_level="info")
    server = uvicorn.Server(config)

    def _maybe_open() -> None:
        url = f"http://127.0.0.1:{settings.port}/"
        # Prefer loopback URL even when bound to 0.0.0.0
        webbrowser.open(url)

    if open_browser:

        def _open_when_ready() -> None:
            import time
            import urllib.request

            deadline = time.time() + 15
            while time.time() < deadline and not server.should_exit:
                try:
                    urllib.request.urlopen(f"http://127.0.0.1:{settings.port}/health", timeout=0.5)
                    _maybe_open()
                    return
                except Exception:
                    time.sleep(0.1)

        threading.Thread(target=_open_when_ready, daemon=True).start()

    if settings.app_mode:
        presence: UiPresence = app.state.ui_presence

        async def _watch_exit() -> None:
            await presence.should_exit.wait()
            server.should_exit = True

        async def _serve() -> None:
            watcher = asyncio.create_task(_watch_exit())
            try:
                await server.serve()
            finally:
                watcher.cancel()

        asyncio.run(_serve())
    else:
        server.run()


if __name__ == "__main__":
    main()
