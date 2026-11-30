from nanoscope_agent.backends.protocol.bs10 import (
    BUFFER_SIZE_DUAL,
    BUFFER_SIZE_SINGLE,
    TIMEOUT_TICK_S,
    TRACE_MODE_ANALOG,
    TRACE_MODE_ANALOG_CHOP,
    ProtocolBackend,
    _plan_clock,
    _timeout_ticks_for_capture,
)
from nanoscope_agent.models import MAX_CAPTURE_SIZE, CaptureConfig, ChannelConfig


def _d_status_replies(n: int = 30) -> list[bytes]:
    """stWait+ts then stAuto+ts+address, repeated for multi-frame Run."""
    out: list[bytes] = []
    for i in range(n):
        out.extend([b"02", b"00000001", b"01", b"00000002", f"{0x100 + i:08X}".encode()])
    return out


class FakeLink:
    def __init__(self) -> None:
        self.written: list[bytes] = []
        # After '?': empty line then revision (matches real BS10: ?\rBS000501\r).
        self._cr_replies = [b"", b"BS000501", *_d_status_replies()]
        self._cr_i = 0
        self.reset_calls = 0
        self.recovered_reset = False

    def close(self) -> None:
        pass

    def reset(self) -> None:
        self.reset_calls += 1

    def drain(self, settle_s: float = 0.05) -> bytes:
        return b""

    def flush_pending(self) -> bytes:
        return b""

    def transact(self, cmd: bytes, *, recover: bool = True) -> bytes:
        self.written.append(cmd)
        return cmd

    def read_until_cr(self, max_bytes: int = 256) -> bytes:
        if self._cr_i < len(self._cr_replies):
            rep = self._cr_replies[self._cr_i]
            self._cr_i += 1
            return rep
        return b"0"

    def read_replies(self, count: int) -> list[bytes]:
        return [self.read_until_cr() for _ in range(count)]

    def read_exact(self, n: int) -> bytes:
        return bytes([(i * 17) % 256 for i in range(n)])


def test_timeout_ticks_stay_near_capture_duration():
    """Padding must not impose a ~20 ms floor (that capped display FPS)."""
    ticks = _timeout_ticks_for_capture(512, 1_000_000.0)
    assert ticks * TIMEOUT_TICK_S < 0.005


def test_plan_clock_two_analog_uses_chop():
    plan = _plan_clock(sample_rate_hz=1e6, analog_count=2, logic=False)
    assert plan.trace_mode == TRACE_MODE_ANALOG_CHOP


def test_plan_clock_one_analog_uses_single():
    plan = _plan_clock(sample_rate_hz=1e6, analog_count=1, logic=False)
    assert plan.trace_mode == TRACE_MODE_ANALOG


async def test_configure_clamps_mixed_size_to_dual_buffer():
    """A+logic uses Dual SRAM (6 KiB); Size must not exceed buffer_width."""
    link = FakeLink()
    backend = ProtocolBackend(link=link)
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
                ),
                ChannelConfig(
                    id="D0",
                    kind="logic",
                    enabled=True,
                    range_v=None,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
            ],
            sample_rate_hz=1e6,
            capture_size=MAX_CAPTURE_SIZE,
            trigger=None,
        )
    )
    plan = _plan_clock(sample_rate_hz=1e6, analog_count=1, logic=True)
    assert plan.buffer_width == BUFFER_SIZE_DUAL
    assert applied.capture_size == BUFFER_SIZE_DUAL
    assert applied.capture_size < MAX_CAPTURE_SIZE


async def test_configure_analog_only_allows_full_sram():
    link = FakeLink()
    backend = ProtocolBackend(link=link)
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
            capture_size=MAX_CAPTURE_SIZE,
            trigger=None,
        )
    )
    assert applied.capture_size == BUFFER_SIZE_SINGLE
    assert applied.capture_size == MAX_CAPTURE_SIZE


async def test_protocol_open_reads_revision_after_empty_reply():
    link = FakeLink()
    backend = ProtocolBackend(link=link)
    info = await backend.open()
    assert link.reset_calls == 1
    assert "BS000501" in info.name
    assert b"?" in link.written


async def test_protocol_open_and_analog_capture():
    link = FakeLink()
    backend = ProtocolBackend(link=link)
    info = await backend.open()
    assert info.backend == "protocol"
    assert b"?" in link.written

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
            capture_size=64,
            trigger=None,
        )
    )
    assert applied.capture_size == 64
    frame = await backend.capture_frame()
    assert len(frame.channels) == 1
    assert frame.channels[0].id == "A"
    assert len(frame.channels[0].samples) == 64
    assert b"D" in link.written
    assert b"A" in link.written


async def test_protocol_mixed_includes_logic():
    link = FakeLink()
    # Extra binary dump for logic after analog.
    link.read_exact = lambda n: bytes([(i * 17) % 256 for i in range(n)])  # type: ignore[method-assign]
    backend = ProtocolBackend(link=link)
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
                    id="D0",
                    kind="logic",
                    enabled=True,
                    range_v=None,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
                ChannelConfig(
                    id="D1",
                    kind="logic",
                    enabled=True,
                    range_v=None,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
            ],
            sample_rate_hz=1e6,
            capture_size=32,
            trigger=None,
        )
    )
    frame = await backend.capture_frame()
    ids = {c.id: c for c in frame.channels}
    assert "A" in ids and ids["A"].kind == "analog"
    assert "D0" in ids and ids["D0"].kind == "logic"
    assert "D1" in ids and all(s in (0, 1) for s in ids["D1"].samples)


async def test_protocol_dual_analog_dumps_half_count_per_channel():
    link = FakeLink()
    # open + wait status replies, then two analog dumps of 16 each (size 32 chop).
    link._cr_replies = [
        b"",
        b"BS000501",
        b"02",
        b"00000001",
        b"01",
        b"00000002",
        b"00000100",
    ]
    lengths: list[int] = []

    def read_exact(n: int) -> bytes:
        lengths.append(n)
        return bytes([(i * 17) % 256 for i in range(n)])

    link.read_exact = read_exact  # type: ignore[method-assign]
    backend = ProtocolBackend(link=link)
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
                    enabled=True,
                    range_v=5.0,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
            ],
            sample_rate_hz=1e6,
            capture_size=32,
            trigger=None,
        )
    )
    assert backend._clock is not None
    assert backend._clock.trace_mode == TRACE_MODE_ANALOG_CHOP
    frame = await backend.capture_frame()
    assert lengths == [16, 16]
    assert {c.id for c in frame.channels} == {"A", "B"}
    assert all(len(c.samples) == 16 for c in frame.channels)
    # Per-channel dt is 2 / aggregate rate for chop.
    assert abs(frame.dt - 2e-6) < 1e-9


async def test_configure_rounds_chop_size_even():
    link = FakeLink()
    backend = ProtocolBackend(link=link)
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
                ),
                ChannelConfig(
                    id="B",
                    kind="analog",
                    enabled=True,
                    range_v=5.0,
                    offset_v=0.0,
                    scale=1.0,
                    attenuation=1.0,
                ),
            ],
            sample_rate_hz=1e6,
            capture_size=33,
            trigger=None,
        )
    )
    assert applied.capture_size == 32


async def test_second_frame_skips_full_trace_reprogram():
    link = FakeLink()
    backend = ProtocolBackend(link=link)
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
                )
            ],
            sample_rate_hz=1e6,
            capture_size=64,
            trigger=None,
        )
    )
    await backend.capture_frame()
    first = len(link.written)
    link.written.clear()
    await backend.capture_frame()
    second = len(link.written)
    # Hot path: > U D + dump only — not a full register rewrite.
    assert second < first
    assert second <= first * 0.55
