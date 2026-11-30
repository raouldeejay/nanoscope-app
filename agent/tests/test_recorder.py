from __future__ import annotations

import asyncio
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.capture.recorder import FrameRecorder
from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.main import create_app
from nanoscope_agent.models import CaptureConfig

from factories import analog, capture, capture_dict, logic


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


def _open_sim(client: TestClient) -> None:
    res = client.post("/device/open", json={"backend": "simulator"})
    assert res.status_code == 200


def _capture_config() -> dict:
    return capture_dict("A", "D0")


def _session_config() -> CaptureConfig:
    return capture(analog(), logic(), sample_rate_hz=100_000, capture_size=64)


@pytest.mark.asyncio
async def test_frame_recorder_writes_jsonl(tmp_path: Path) -> None:
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    recorder = FrameRecorder()
    out = tmp_path / "rec.jsonl"

    await session.start(_session_config(), mode="frame")
    status = await recorder.start(session, out)
    assert status.recording is True
    assert status.path == str(out)

    # Wait until a few frames land on disk.
    for _ in range(50):
        if recorder.status().frames >= 3:
            break
        await asyncio.sleep(0.02)

    stop = await recorder.stop()
    await session.stop()
    await backend.close()

    assert stop.recording is False
    assert stop.frames >= 1
    assert out.is_file()
    lines = out.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) >= 1
    row = json.loads(lines[0])
    assert "t0" in row and "dt" in row and "seq" in row
    assert any(ch["id"] == "A" for ch in row["channels"])


@pytest.mark.asyncio
async def test_recorder_clears_flag_when_session_stops(tmp_path: Path) -> None:
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    recorder = FrameRecorder()
    out = tmp_path / "rec2.jsonl"
    await session.start(_session_config(), mode="frame")
    await recorder.start(session, out)
    for _ in range(50):
        if recorder.status().frames >= 1:
            break
        await asyncio.sleep(0.02)
    await session.stop()
    await asyncio.sleep(0.05)
    assert recorder.recording is False
    await backend.close()


def test_record_rest_start_stop(client: TestClient, tmp_path: Path) -> None:
    """REST arms/disarms the recorder; frame I/O covered by the asyncio unit test."""
    _open_sim(client)
    out = tmp_path / "api-rec.jsonl"
    start = client.post("/capture/record/start", json={"path": str(out)})
    assert start.status_code == 200
    assert start.json()["recording"] is True
    assert start.json()["path"] == str(out)

    status = client.get("/capture/record/status")
    assert status.status_code == 200
    assert status.json()["recording"] is True

    stop = client.post("/capture/record/stop")
    assert stop.status_code == 200
    assert stop.json()["recording"] is False
    assert stop.json()["path"] == str(out)


def test_device_close_stops_recording(client: TestClient, tmp_path: Path) -> None:
    _open_sim(client)
    out = tmp_path / "close-rec.jsonl"
    assert client.post("/capture/record/start", json={"path": str(out)}).json()["recording"]
    assert client.post("/device/close").status_code == 200
    assert client.get("/capture/record/status").json()["recording"] is False


def test_stream_start_sets_mode(client: TestClient) -> None:
    _open_sim(client)
    res = client.post("/capture/stream/start", json=_capture_config())
    assert res.status_code == 200
    status = client.get("/capture/status")
    assert status.json()["state"] == "running"
    assert status.json()["mode"] == "stream"
    client.post("/capture/stop")
    assert client.get("/capture/status").json()["mode"] == "frame"


def test_stream_prefers_small_size_for_fps(client: TestClient) -> None:
    _open_sim(client)
    cfg = _capture_config()
    cfg["capture_size"] = 4096
    res = client.post("/capture/stream/start", json=cfg)
    assert res.status_code == 200
    assert res.json()["applied"]["capture_size"] <= 256
    client.post("/capture/stop")


def test_frame_start_mode(client: TestClient) -> None:
    _open_sim(client)
    client.post("/capture/start", json=_capture_config())
    assert client.get("/capture/status").json()["mode"] == "frame"
    client.post("/capture/stop")
