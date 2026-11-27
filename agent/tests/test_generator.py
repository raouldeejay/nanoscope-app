import asyncio

import pytest

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.generator.controller import GeneratorController
from nanoscope_agent.models import CaptureConfig, ChannelConfig, GeneratorConfig


def _capture_config() -> CaptureConfig:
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
        sample_rate_hz=50_000,
        capture_size=500,
        trigger=None,
    )


def _zero_cross_period(samples: list[float], dt: float) -> float | None:
    crosses = []
    for i in range(1, len(samples)):
        if samples[i - 1] <= 0 < samples[i]:
            crosses.append(i)
    if len(crosses) < 2:
        return None
    gaps = [crosses[i] - crosses[i - 1] for i in range(1, len(crosses))]
    return (sum(gaps) / len(gaps)) * dt


@pytest.mark.asyncio
async def test_set_generator_while_session_running():
    backend = SimulatorBackend()
    await backend.open()
    session = CaptureSession(backend)
    gen = GeneratorController(backend)

    frames: list = []
    gate = asyncio.Event()

    async def collect():
        async for frame in session.subscribe():
            if not gate.is_set():
                continue
            frames.append(frame)
            if len(frames) >= 4:
                break

    collector = asyncio.create_task(collect())
    await session.start(_capture_config())
    applied, supported = await gen.apply(
        GeneratorConfig(
            enabled=True,
            wave="sine",
            frequency_hz=2000.0,
            amplitude_v=1.0,
            offset_v=0.0,
            symmetry=0.5,
        )
    )
    assert supported is True
    assert applied.frequency_hz == 2000.0
    gate.set()
    await asyncio.wait_for(collector, timeout=2.0)
    await session.stop()
    assert len(frames) >= 4

    late = frames[-1]
    period = _zero_cross_period(late.channels[0].samples, late.dt)
    assert period is not None
    assert abs(period - (1 / 2000.0)) < 0.0003
