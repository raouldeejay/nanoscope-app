from __future__ import annotations

import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from nanoscope_agent.app_lifecycle import UiPresence
from nanoscope_agent.config import AgentSettings
from nanoscope_agent.main import create_app


def test_health_reports_app_mode_false_by_default():
    client = TestClient(create_app())
    body = client.get("/health").json()
    assert body["ok"] is True
    assert body.get("app_mode") is False


def test_health_reports_app_mode_true():
    settings = AgentSettings(app_mode=True)
    client = TestClient(create_app(settings=settings))
    assert client.get("/health").json()["app_mode"] is True


def test_ws_ui_no_exit_when_not_app_mode():
    settings = AgentSettings(app_mode=False)
    app = create_app(settings=settings)
    presence: UiPresence = app.state.ui_presence
    client = TestClient(app)
    with client.websocket_connect("/ws/ui") as ws:
        assert presence.client_count == 1
        ws.close()
    assert presence.client_count == 0
    assert not presence.should_exit.is_set()


@pytest.mark.asyncio
async def test_ws_ui_sets_exit_after_grace_in_app_mode():
    presence = UiPresence(app_mode=True, grace_s=0.05)
    await presence.connect()
    assert presence.client_count == 1
    await presence.disconnect()
    assert presence.client_count == 0
    await asyncio.sleep(0.1)
    assert presence.should_exit.is_set()


@pytest.mark.asyncio
async def test_two_ui_clients_one_disconnect_keeps_alive():
    presence = UiPresence(app_mode=True, grace_s=0.05)
    await presence.connect()
    await presence.connect()
    await presence.disconnect()
    await asyncio.sleep(0.1)
    assert not presence.should_exit.is_set()
    assert presence.client_count == 1
    await presence.disconnect()
    await asyncio.sleep(0.1)
    assert presence.should_exit.is_set()


def test_serve_ui_index_html(tmp_path: Path):
    (tmp_path / "index.html").write_text("nanoscope-ui", encoding="utf-8")
    settings = AgentSettings(ui_static_dir=str(tmp_path))
    client = TestClient(create_app(settings=settings))
    response = client.get("/")
    assert response.status_code == 200
    assert "nanoscope-ui" in response.text


def test_serve_ui_missing_dir_raises(tmp_path: Path):
    missing = tmp_path / "nope"
    settings = AgentSettings(ui_static_dir=str(missing))
    with pytest.raises(FileNotFoundError):
        create_app(settings=settings)
