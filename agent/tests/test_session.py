import asyncio

import pytest

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.models import CaptureConfig

from factories import capture


def _config(sample_rate_hz: float = 1e6, capture_size: int = 64) -> CaptureConfig:
    return capture(sample_rate_hz=sample_rate_hz, capture_size=capture_size)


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


@pytest.mark.asyncio
async def test_single_does_not_leave_run_loop():
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    applied, warnings, frame = await session.single(_config(capture_size=32))
    assert applied.capture_size == 32
    assert frame.dt > 0
    assert session.state == "idle"
    assert session._task is None


class _FlakyThenOkBackend:
    """Fails with TimeoutError a few times, then emits frames (soft-stream stall)."""

    def __init__(self, fails: int = 2) -> None:
        self._left = fails
        self.recovers = 0
        self._sim = SimulatorBackend()

    async def open(self):
        return await self._sim.open()

    async def close(self) -> None:
        await self._sim.close()

    async def configure(self, config: CaptureConfig) -> CaptureConfig:
        return await self._sim.configure(config)

    async def capture_frame(self):
        if self._left > 0:
            self._left -= 1
            raise TimeoutError("timeout waiting for CR-terminated reply")
        return await self._sim.capture_frame()

    async def recover_capture(self) -> None:
        self.recovers += 1

    async def set_generator(self, config):
        return await self._sim.set_generator(config)

    async def get_status(self):
        return await self._sim.get_status()


@pytest.mark.asyncio
async def test_run_loop_retries_transient_timeouts():
    backend = _FlakyThenOkBackend(fails=2)
    await backend.open()
    session = CaptureSession(backend)
    frames: list = []

    async def collect():
        async for frame in session.subscribe():
            frames.append(frame)
            if len(frames) >= 2:
                break

    collector = asyncio.create_task(collect())
    await session.start(_config(capture_size=32))
    await asyncio.wait_for(collector, timeout=3.0)
    await session.stop()
    assert len(frames) >= 2
    assert backend.recovers >= 2
    assert session.state == "idle"


@pytest.mark.asyncio
async def test_subscriber_replace_grace_keeps_running():
    """Mirrors ws.py: brief zero-subscriber gap must not stop if a client returns."""
    from nanoscope_agent.api.ws import _LAST_CLIENT_STOP_GRACE_S

    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    await session.start(_config(capture_size=32))

    async def brief_subscribe():
        agen = session.subscribe()
        await agen.__anext__()
        await agen.aclose()

    await brief_subscribe()
    assert session.subscriber_count == 0
    await asyncio.sleep(_LAST_CLIENT_STOP_GRACE_S * 0.4)
    # Resubscribe before grace elapses — capture should still be running.
    collector_done = asyncio.Event()

    async def hold():
        async for _ in session.subscribe():
            collector_done.set()
            break

    task = asyncio.create_task(hold())
    await asyncio.wait_for(collector_done.wait(), timeout=2.0)
    assert session.state == "running"
    await session.stop()
    await task
