from nanoscope_agent.backends.protocol.bs10 import ProtocolBackend
from nanoscope_agent.models import CaptureConfig, ChannelConfig


class FakeLink:
    def __init__(self) -> None:
        self.written: list[bytes] = []
        # After '?': empty line then revision (matches real BS10: ?\rBS000501\r)
        self._cr_replies = [b"", b"BS000501", b"01", b"00000010", b"00001000"]
        self._cr_i = 0
        self.reset_calls = 0

    def close(self) -> None:
        pass

    def reset(self) -> None:
        self.reset_calls += 1

    def drain(self) -> bytes:
        return b""

    def transact(self, cmd: bytes) -> bytes:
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
