from __future__ import annotations

from pydantic import BaseModel, Field


class AgentSettings(BaseModel):
    host: str = "127.0.0.1"
    port: int = 8787
    allow_lan: bool = False


def bind_host(settings: AgentSettings) -> str:
    if settings.allow_lan:
        return "0.0.0.0"
    return settings.host
