from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.models import CaptureConfig, ChannelConfig


async def test_simulator_clamps_capture_size():
    backend = SimulatorBackend()
    await backend.open()
    applied = await backend.configure(
        CaptureConfig(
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
            sample_rate_hz=1e6,
            capture_size=999999,
            trigger=None,
        )
    )
    assert applied.capture_size == 12000


async def test_simulator_frame_shape():
    backend = SimulatorBackend()
    await backend.open()
    await backend.configure(
        CaptureConfig(
            channels=[
                ChannelConfig(
                    id="A",
                    kind="analog",
                    enabled=True,
                    range_v=5.0,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
                ChannelConfig(
                    id="B",
                    kind="analog",
                    enabled=False,
                    range_v=5.0,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
            ],
            sample_rate_hz=1e6,
            capture_size=256,
            trigger=None,
        )
    )
    frame = await backend.capture_frame()
    assert len(frame.channels) == 1
    ch = frame.channels[0]
    assert ch.id == "A"
    assert ch.kind == "analog"
    assert len(ch.samples) == 256
    assert all(isinstance(s, float) for s in ch.samples)
    assert frame.dt == 1e-6
