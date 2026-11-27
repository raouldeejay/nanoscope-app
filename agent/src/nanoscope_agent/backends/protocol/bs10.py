from __future__ import annotations

import time
from typing import Protocol as TypingProtocol

from nanoscope_agent.backends.protocol.bytecode import encode_register_store
from nanoscope_agent.backends.protocol.serial_link import SerialLink, list_candidate_ports
from nanoscope_agent.models import (
    MAX_CAPTURE_SIZE,
    MIN_CAPTURE_SIZE,
    MIN_SAMPLE_RATE_HZ,
    CaptureConfig,
    ChannelSamples,
    DeviceInfo,
    DeviceStatus,
    Frame,
    GeneratorConfig,
)

# Register map from BitScope VM / ScopeThing (BS05-tested; Nano uses same VM family).
REG_SAMPLE_ADDRESS = 0x08  # U24
REG_CLOCK_SCALE = 0x14  # U16
REG_DUMP_REPEAT = 0x16  # U16
REG_DUMP_COUNT = 0x1C  # U16
REG_DUMP_MODE = 0x1E  # U8
REG_TRACE_MODE = 0x21  # U8
REG_TRACE_INTRO = 0x26  # U16
REG_TRACE_OUTRO = 0x2A  # U16
REG_CLOCK_TICKS = 0x2E  # U16
REG_BUFFER_MODE = 0x31  # U8
REG_DUMP_CHAN = 0x30  # U8
REG_ANALOG_ENABLE = 0x37  # U8
REG_DIGITAL_ENABLE = 0x38  # U8

# ScopeThing TraceMode / BufferMode values.
TRACE_MODE_ANALOG_FAST = 4
TRACE_MODE_MIXED_FAST = 5
TRACE_MODE_LOGIC_FAST = 15
BUFFER_MODE_SINGLE = 0
BUFFER_MODE_DUAL = 2
DUMP_MODE_RAW = 0
DUMP_CHAN_LOGIC = 128

# Master clock ~40 MHz on BitScope pocket devices (ScopeThing / docs).
PRIMARY_CLOCK_HZ = 40_000_000.0


class _Link(TypingProtocol):
    def close(self) -> None: ...
    def reset(self) -> None: ...
    def drain(self) -> bytes: ...
    def transact(self, cmd: bytes) -> bytes: ...
    def read_until_cr(self, max_bytes: int = 256) -> bytes: ...
    def read_replies(self, count: int) -> list[bytes]: ...
    def read_exact(self, n: int) -> bytes: ...


class ProtocolBackend:
    """BitScope Nano (BS10) via Atomic Bytecode over FTDI serial."""

    def __init__(self, port: str | None = None, link: _Link | None = None) -> None:
        self._port_path = port
        self._link = link
        self._open = False
        self._config: CaptureConfig | None = None
        self._revision = "unknown"
        self._generator = GeneratorConfig()
        self._info = DeviceInfo(id="bs10", name="BitScope Nano", backend="protocol")

    async def open(self) -> DeviceInfo:
        if self._link is None:
            path = self._port_path
            if not path:
                candidates = list_candidate_ports()
                if not candidates:
                    raise RuntimeError("no BitScope/FTDI serial ports found")
                path = candidates[0].path
                self._port_path = path
            self._link = SerialLink.open_path(path)
        assert self._link is not None
        # Real device replies to '?' as: echo '?', then '\r', then 'BS000501\r'.
        # Consuming only the first CR leaves 'BS0005…' in the buffer and breaks
        # the next register write echo check.
        self._link.reset()
        self._link.transact(b"?")
        try:
            replies = self._link.read_replies(2)
            rev = next((r for r in replies if r), b"")
            self._revision = rev.decode("ascii", errors="replace") or "unknown"
        except TimeoutError:
            self._revision = "unknown"
        self._link.drain()
        self._open = True
        self._info = DeviceInfo(
            id=f"bs10:{self._port_path or 'injected'}",
            name=f"BitScope Nano ({self._revision})",
            backend="protocol",
        )
        return self._info

    async def close(self) -> None:
        if self._link is not None:
            self._link.close()
            self._link = None
        self._open = False
        self._config = None

    async def configure(self, config: CaptureConfig) -> CaptureConfig:
        if not self._open or self._link is None:
            raise RuntimeError("device not open")
        size = max(MIN_CAPTURE_SIZE, min(MAX_CAPTURE_SIZE, int(config.capture_size)))
        rate = max(MIN_SAMPLE_RATE_HZ, float(config.sample_rate_hz))
        applied = config.model_copy(update={"capture_size": size, "sample_rate_hz": rate})
        self._config = applied
        return applied

    def _store(self, address: int, value: int, width: int = 1) -> None:
        assert self._link is not None
        data = value.to_bytes(width, "little")
        self._link.transact(encode_register_store(address, data))

    async def capture_frame(self) -> Frame:
        if not self._open or self._link is None or self._config is None:
            raise RuntimeError("device not configured")
        cfg = self._config
        enabled_analog = [c for c in cfg.channels if c.enabled and c.kind == "analog"]
        enabled_logic = [c for c in cfg.channels if c.enabled and c.kind == "logic"]
        if not enabled_analog and not enabled_logic:
            raise RuntimeError("no channels enabled")

        ticks = max(1, int(round(PRIMARY_CLOCK_HZ / cfg.sample_rate_hz)))
        actual_rate = PRIMARY_CLOCK_HZ / ticks
        dt = 1.0 / actual_rate
        n = cfg.capture_size

        analog_enable = 0
        for ch in enabled_analog:
            if ch.id.upper() == "A":
                analog_enable |= 0x01
            elif ch.id.upper() == "B":
                analog_enable |= 0x02

        logic_enable = 0
        for ch in enabled_logic:
            if ch.id.upper().startswith("D") and ch.id[1:].isdigit():
                bit = int(ch.id[1:])
                if 0 <= bit <= 7:
                    logic_enable |= 1 << bit

        if enabled_analog and enabled_logic:
            trace_mode, buffer_mode = TRACE_MODE_MIXED_FAST, BUFFER_MODE_DUAL
        elif enabled_logic:
            trace_mode, buffer_mode = TRACE_MODE_LOGIC_FAST, BUFFER_MODE_SINGLE
        else:
            trace_mode, buffer_mode = TRACE_MODE_ANALOG_FAST, BUFFER_MODE_SINGLE

        self._store(REG_TRACE_MODE, trace_mode)
        self._store(REG_BUFFER_MODE, buffer_mode)
        self._store(REG_CLOCK_SCALE, 1, width=2)
        self._store(REG_CLOCK_TICKS, ticks, width=2)
        self._store(REG_TRACE_INTRO, 0, width=2)
        self._store(REG_TRACE_OUTRO, n, width=2)
        self._store(REG_ANALOG_ENABLE, analog_enable)
        self._store(REG_DIGITAL_ENABLE, logic_enable)
        self._store(REG_SAMPLE_ADDRESS, 0, width=3)

        self._link.transact(b">")
        self._link.transact(b"U")
        self._link.transact(b"D")

        try:
            _status = self._link.read_until_cr()
            _timestamp = self._link.read_until_cr()
            address_hex = self._link.read_until_cr()
            address = int(address_hex or b"0", 16)
        except TimeoutError:
            address = n
        self._link.drain()

        channels: list[ChannelSamples] = []
        start = (address - n) % (1 << 24)

        for dump_i, ch in enumerate(enabled_analog):
            self._store(REG_SAMPLE_ADDRESS, start, width=3)
            self._store(REG_DUMP_MODE, DUMP_MODE_RAW)
            self._store(REG_DUMP_CHAN, dump_i)
            self._store(REG_DUMP_COUNT, n, width=2)
            self._store(REG_DUMP_REPEAT, 1, width=2)
            self._link.transact(b">")
            self._link.transact(b"A")
            raw = self._link.read_exact(n)
            span = ch.range_v or 5.0
            samples = [((b / 255.0) - 0.5) * 2 * span * ch.attenuation for b in raw]
            channels.append(ChannelSamples(id=ch.id, kind="analog", samples=samples))

        if enabled_logic:
            self._store(REG_SAMPLE_ADDRESS, start, width=3)
            self._store(REG_DUMP_MODE, DUMP_MODE_RAW)
            self._store(REG_DUMP_CHAN, DUMP_CHAN_LOGIC)
            self._store(REG_DUMP_COUNT, n, width=2)
            self._store(REG_DUMP_REPEAT, 1, width=2)
            self._link.transact(b">")
            self._link.transact(b"A")
            raw = self._link.read_exact(n)
            for ch in enabled_logic:
                bit = int(ch.id[1:])
                mask = 1 << bit
                bits = [1 if (b & mask) else 0 for b in raw]
                channels.append(ChannelSamples(id=ch.id, kind="logic", samples=bits))

        return Frame(t0=time.time(), dt=dt, channels=channels)

    async def set_generator(self, config: GeneratorConfig) -> GeneratorConfig:
        """BS10 VSR generator over raw protocol is not fully mapped yet.

        Disabled state is accepted so the UI can turn generation off safely.
        Enabling raises NotImplementedError → API reports supported=false.
        """
        self._generator = config
        if config.enabled:
            raise NotImplementedError(
                "BS10 waveform generator via protocol not mapped yet; "
                "use simulator or loop WavePort after a future update"
            )
        return self._generator

    async def get_status(self) -> DeviceStatus:
        return DeviceStatus(
            connected=self._open,
            backend="protocol" if self._open else None,
            device=self._info if self._open else None,
            message=None if self._open else "closed",
        )
