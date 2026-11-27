import asyncio

import pytest

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.models import CaptureConfig, ChannelConfig


def _config(sample_rate_hz: float = 1e6, capture_size: int = 64) -> CaptureConfig:
    return CaptureConfig(
        channels=[
            ChannelConfig(
                id="A",
                kind="analog",
                enabled=True,
                range_v=5.0,
                offset_v=0.0,
                scale=1.0,
                attenuation=1.0,
            )
        ],
        sample_rate_hz=sample_rate_hz,
        capture_size=capture_size,
        trigger=None,
    )


@pytest.mark.asyncio
async def test_session_emits_frames_while_running():
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    frames = []

    async def collect():
        async for frame in session.subscribe():
            frames.append(frame)
            if len(frames) >= 3:
                break

    collector = asyncio.create_task(collect())
    await session.start(_config())
    await asyncio.wait_for(collector, timeout=2.0)
    await session.stop()
    assert len(frames) >= 3
    assert session.state == "idle"


@pytest.mark.asyncio
async def test_invalid_rate_clamped():
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    applied, warnings = await session.start(_config(sample_rate_hz=0))
    assert applied.sample_rate_hz >= 1.0
    assert warnings
    await session.stop()
