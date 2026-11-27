from __future__ import annotations

from fastapi import FastAPI

from nanoscope_agent.api.rest import router as rest_router
from nanoscope_agent.api.ws import router as ws_router
from nanoscope_agent.config import AgentSettings, bind_host


def create_app() -> FastAPI:
    app = FastAPI(title="Nanoscope Agent", version="0.1.0")
    app.state.backend = None
    app.state.session = None
    app.state.generator = None
    app.include_router(rest_router)
    app.include_router(ws_router)
    return app


def main() -> None:
    import uvicorn

    settings = AgentSettings()
    uvicorn.run(
        "nanoscope_agent.main:create_app",
        factory=True,
        host=bind_host(settings),
        port=settings.port,
        reload=False,
    )


if __name__ == "__main__":
    main()
