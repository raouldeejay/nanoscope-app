from __future__ import annotations

import math
import time
from dataclasses import dataclass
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

# Register map from BitScope VM / ScopeThing (BS10 = VM10 family).
REG_SAMPLE_ADDRESS = 0x08  # U24
REG_TRIGGER_LOGIC = 0x05  # U8
REG_TRIGGER_MASK = 0x06  # U8
REG_SPOCK_OPTION = 0x07  # U8
REG_CLOCK_SCALE = 0x14  # U16
REG_DUMP_REPEAT = 0x16  # U16
REG_DUMP_SEND = 0x18  # U16
REG_DUMP_SKIP = 0x1A  # U16
REG_DUMP_COUNT = 0x1C  # U16
REG_DUMP_MODE = 0x1E  # U8
REG_TRACE_MODE = 0x21  # U8
REG_TRACE_INTRO = 0x26  # U16
REG_TRACE_OUTRO = 0x2A  # U16
REG_TIMEOUT = 0x2C  # U16
REG_CLOCK_TICKS = 0x2E  # U16
REG_DUMP_CHAN = 0x30  # U8
REG_BUFFER_MODE = 0x31  # U8
REG_TRIGGER_INTRO = 0x32  # U16
REG_TRIGGER_OUTRO = 0x34  # U16
REG_ANALOG_ENABLE = 0x37  # U8
REG_DIGITAL_ENABLE = 0x38  # U8
REG_CONVERTER_LO = 0x64  # U16
REG_CONVERTER_HI = 0x66  # U16
REG_KITCHEN_SINK_B = 0x7C  # U8

# Trace / buffer modes (BitScope VM table).
TRACE_MODE_ANALOG = 0
TRACE_MODE_MIXED = 1
TRACE_MODE_ANALOG_CHOP = 2
TRACE_MODE_MIXED_CHOP = 3
TRACE_MODE_ANALOG_FAST = 4
TRACE_MODE_MIXED_FAST = 5
TRACE_MODE_ANALOG_FAST_CHOP = 6
TRACE_MODE_MIXED_FAST_CHOP = 7
TRACE_MODE_LOGIC = 10
TRACE_MODE_LOGIC_FAST = 15
BUFFER_MODE_SINGLE = 0
BUFFER_MODE_CHOP = 1
BUFFER_MODE_DUAL = 2
BUFFER_MODE_CHOP_DUAL = 3
DUMP_MODE_RAW = 0
DUMP_CHAN_LOGIC = 128

# Master clock and buffer (BS10 / Mini).
PRIMARY_CLOCK_HZ = 40_000_000.0
# Auto-timeout tick = 256 primary clocks ≈ 6.4 µs (VM docs).
TIMEOUT_TICK_S = 256.0 / PRIMARY_CLOCK_HZ
BUFFER_SIZE_SINGLE = 12 * 1024
BUFFER_SIZE_DUAL = 6 * 1024

# VM10 (Nano) 5.2 V converter DAC pair from BitScope range table.
CONVERTER_LO_5V2 = 0x44A7
CONVERTER_HI_5V2 = 0x8D42

# Trace status tokens returned by `D`.
ST_DONE = 0
ST_AUTO = 1
ST_WAIT = 2


@dataclass(frozen=True)
class _ClockPlan:
    trace_mode: int
    buffer_mode: int
    ticks: int
    scale: int
    sample_rate_hz: float
    buffer_width: int


def _timeout_ticks_for_capture(capture_size: int, sample_rate_hz: float) -> int:
    """Auto-timeout just above the acquisition window (not a multi‑ms FPS floor)."""
    rate = max(MIN_SAMPLE_RATE_HZ, float(sample_rate_hz))
    capture_s = (max(1, int(capture_size)) + 16) / rate
    # ~1 ms pad (was 20 ms and dominated soft-stream refresh).
    timeout_ticks = int(math.ceil((capture_s + 0.001) / TIMEOUT_TICK_S))
    return max(1, min(0xFFFF, timeout_ticks))


class _Link(TypingProtocol):
    recovered_reset: bool

    def close(self) -> None: ...
    def reset(self) -> None: ...
    def drain(self, settle_s: float = 0.05) -> bytes: ...
    def flush_pending(self) -> bytes: ...
    def transact(self, cmd: bytes) -> bytes: ...
    def read_until_cr(self, max_bytes: int = 256) -> bytes: ...
    def read_replies(self, count: int) -> list[bytes]: ...
    def read_exact(self, n: int) -> bytes: ...


def _plan_clock(
    *,
    sample_rate_hz: float,
    analog_count: int,
    logic: bool,
) -> _ClockPlan:
    """Pick a VM clock/trace mode whose tick limits can hit the requested rate.

    Two analogue channels require Chop (or ChopDual) modes — Single/Dual only
    capture one analogue stream and produce nonsense when A+B are both enabled.
    """
    rate = max(MIN_SAMPLE_RATE_HZ, float(sample_rate_hz))
    analog_count = max(0, int(analog_count))
    # (trace, buffer, tick_lo, tick_hi, max_scale, buffer_width)
    if analog_count >= 2 and logic:
        candidates = (
            (TRACE_MODE_MIXED_CHOP, BUFFER_MODE_CHOP_DUAL, 13, 40, 16383, BUFFER_SIZE_SINGLE),
            (TRACE_MODE_MIXED_FAST_CHOP, BUFFER_MODE_CHOP_DUAL, 8, 40, 1, BUFFER_SIZE_SINGLE),
        )
    elif analog_count >= 2:
        candidates = (
            (TRACE_MODE_ANALOG_CHOP, BUFFER_MODE_CHOP, 13, 40, 16383, BUFFER_SIZE_SINGLE),
            (TRACE_MODE_ANALOG_FAST_CHOP, BUFFER_MODE_CHOP, 8, 40, 1, BUFFER_SIZE_SINGLE),
        )
    elif analog_count >= 1 and logic:
        candidates = (
            (TRACE_MODE_MIXED, BUFFER_MODE_DUAL, 15, 40, 16383, BUFFER_SIZE_DUAL),
            (TRACE_MODE_MIXED_FAST, BUFFER_MODE_DUAL, 8, 14, 1, BUFFER_SIZE_DUAL),
        )
    elif logic:
        candidates = (
            (TRACE_MODE_LOGIC, BUFFER_MODE_SINGLE, 5, 16384, 1, BUFFER_SIZE_SINGLE),
            (TRACE_MODE_LOGIC_FAST, BUFFER_MODE_SINGLE, 4, 4, 1, BUFFER_SIZE_SINGLE),
        )
    else:
        candidates = (
            (TRACE_MODE_ANALOG, BUFFER_MODE_SINGLE, 15, 40, 16383, BUFFER_SIZE_SINGLE),
            (TRACE_MODE_ANALOG_FAST, BUFFER_MODE_SINGLE, 8, 14, 1, BUFFER_SIZE_SINGLE),
        )

    best: _ClockPlan | None = None
    best_err = float("inf")
    for trace_mode, buffer_mode, tick_lo, tick_hi, max_scale, buf_w in candidates:
        ideal_ticks = PRIMARY_CLOCK_HZ / rate
        scale = 1
        if ideal_ticks > tick_hi and max_scale > 1:
            scale = min(max_scale, max(1, int(math.ceil(ideal_ticks / tick_hi))))
            ideal_ticks = PRIMARY_CLOCK_HZ / (rate * scale)
        ticks = int(round(ideal_ticks))
        ticks = max(tick_lo, min(tick_hi, ticks))
        actual = PRIMARY_CLOCK_HZ / (ticks * scale)
        err = abs(actual - rate) / rate
        if err < best_err:
            best_err = err
            best = _ClockPlan(trace_mode, buffer_mode, ticks, scale, actual, buf_w)
    assert best is not None
    return best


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
        self._clock: _ClockPlan | None = None
        self._trace_armed = False
        self._dump_armed = False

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
        self._clock = None
        self._trace_armed = False
        self._dump_armed = False

    async def recover_capture(self) -> None:
        """Drain/resync after a soft-stream timeout so the next frame can re-arm."""
        if self._link is None:
            return
        try:
            self._link.drain(settle_s=0.02)
            self._link.flush_pending()
        except Exception:
            pass
        self._trace_armed = False
        self._dump_armed = False

    async def configure(self, config: CaptureConfig) -> CaptureConfig:
        if not self._open or self._link is None:
            raise RuntimeError("device not open")
        size = max(MIN_CAPTURE_SIZE, min(MAX_CAPTURE_SIZE, int(config.capture_size)))
        analog_count = sum(1 for c in config.channels if c.enabled and c.kind == "analog")
        enabled_logic = any(c.enabled and c.kind == "logic" for c in config.channels)
        if analog_count == 0 and not enabled_logic:
            raise RuntimeError("no channels enabled")
        # Chop dumps split the buffer evenly; keep Size divisible by analog count.
        if analog_count > 1 and size % analog_count:
            size = max(analog_count, size - (size % analog_count))
        plan = _plan_clock(
            sample_rate_hz=config.sample_rate_hz,
            analog_count=analog_count,
            logic=enabled_logic,
        )
        # Dual / chop-dual SRAM is half-width; dumping past buffer_width desyncs.
        size = min(size, plan.buffer_width)
        if plan.buffer_mode in (BUFFER_MODE_DUAL, BUFFER_MODE_CHOP_DUAL) and size % 2:
            size = max(2, size - 1)
        self._clock = plan
        applied = config.model_copy(
            update={"capture_size": size, "sample_rate_hz": plan.sample_rate_hz}
        )
        self._config = applied
        # New config → full register program on next capture_frame.
        self._trace_armed = False
        self._dump_armed = False
        return applied

    def _store(self, address: int, value: int, width: int = 1) -> None:
        assert self._link is not None
        data = value.to_bytes(width, "little")
        self._link.transact(encode_register_store(address, data))
        # Silent echo recovery resets the VM; force a full reprogram next frame.
        if getattr(self._link, "recovered_reset", False):
            self._link.recovered_reset = False
            self._trace_armed = False
            self._dump_armed = False

    def _raise_if_recovered(self, where: str) -> None:
        if getattr(self._link, "recovered_reset", False):
            assert self._link is not None
            self._link.recovered_reset = False
            self._trace_armed = False
            self._dump_armed = False
            raise RuntimeError(f"vm reset during {where}; retry capture")

    def _dump_raw(self, *, start: int, chan: int, count: int, buffer_mode: int) -> bytes:
        """Program dump engine (once) and read `count` raw bytes from `chan`."""
        assert self._link is not None
        self._store(REG_SAMPLE_ADDRESS, start, width=3)
        if not self._dump_armed:
            self._store(REG_BUFFER_MODE, buffer_mode)
            self._store(REG_DUMP_MODE, DUMP_MODE_RAW)
            self._store(REG_DUMP_REPEAT, 1, width=2)
            self._store(REG_DUMP_SEND, 1, width=2)
            self._store(REG_DUMP_SKIP, 0, width=2)
            self._dump_armed = True
        self._store(REG_DUMP_CHAN, chan)
        self._store(REG_DUMP_COUNT, count, width=2)
        self._link.transact(b">")
        self._raise_if_recovered("dump spock")
        self._link.transact(b"A")
        self._raise_if_recovered("dump")
        raw = self._link.read_exact(count)
        self._link.flush_pending()
        return raw

    def _wait_trace_complete(self, deadline_s: float = 3.0) -> tuple[int, int]:
        """Consume `D` status packets until Done/Auto/Stop; return (code, address)."""
        assert self._link is not None
        deadline = time.monotonic() + deadline_s
        while time.monotonic() < deadline:
            token = self._link.read_until_cr()
            try:
                code = int(token, 16)
            except ValueError as exc:
                raise RuntimeError(f"bad trace status token: {token!r}") from exc
            if code == ST_WAIT:
                # stWait payload: timestamp only
                self._link.read_until_cr()
                continue
            if code in (ST_DONE, ST_AUTO):
                self._link.read_until_cr()  # timestamp
                address = int(self._link.read_until_cr() or b"0", 16)
                return code, address
            # Unknown / stop — try to read an address if present.
            try:
                self._link.read_until_cr()
                address = int(self._link.read_until_cr() or b"0", 16)
                return code, address
            except TimeoutError:
                break
        raise TimeoutError("trace did not complete (no trigger/timeout)")

    async def capture_frame(self) -> Frame:
        last_exc: BaseException | None = None
        for _ in range(2):
            try:
                return await self._capture_frame_impl()
            except Exception as exc:
                # Echo recovery / reset leaves registers cold — reprogram and retry once.
                self._trace_armed = False
                self._dump_armed = False
                last_exc = exc
                if "vm reset" in str(exc).lower():
                    continue
                raise
        assert last_exc is not None
        raise last_exc

    async def _capture_frame_impl(self) -> Frame:
        if not self._open or self._link is None or self._config is None or self._clock is None:
            raise RuntimeError("device not configured")
        cfg = self._config
        plan = self._clock
        enabled_analog = sorted(
            [c for c in cfg.channels if c.enabled and c.kind == "analog"],
            key=lambda c: c.id.upper(),
        )
        enabled_logic = [c for c in cfg.channels if c.enabled and c.kind == "logic"]
        if not enabled_analog and not enabled_logic:
            raise RuntimeError("no channels enabled")

        n = cfg.capture_size
        n_analog = len(enabled_analog)
        # Chop modes alternate converters: per-channel rate is aggregate / N.
        dt = n_analog / plan.sample_rate_hz if n_analog > 1 else 1.0 / plan.sample_rate_hz
        dump_count = max(1, n // n_analog) if n_analog > 1 else n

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

        timeout_ticks = _timeout_ticks_for_capture(n, plan.sample_rate_hz)

        if self._trace_armed:
            # Hot path: VM keeps clock/enable/trigger; only rewind.
            self._link.flush_pending()
            self._store(REG_SAMPLE_ADDRESS, 0, width=3)
            # Echo recovery may have reset the VM mid-store → fall through to full program.

        if not self._trace_armed:
            # First frame, after configure, or after silent serial reset.
            self._link.drain(settle_s=0.002)
            self._store(REG_TRACE_MODE, plan.trace_mode)
            self._store(REG_BUFFER_MODE, plan.buffer_mode)
            self._store(REG_CLOCK_SCALE, plan.scale, width=2)
            self._store(REG_CLOCK_TICKS, plan.ticks, width=2)
            self._store(REG_TRACE_INTRO, 0, width=2)
            self._store(REG_TRACE_OUTRO, n, width=2)
            self._store(REG_TIMEOUT, timeout_ticks, width=2)
            self._store(REG_CONVERTER_LO, CONVERTER_LO_5V2, width=2)
            self._store(REG_CONVERTER_HI, CONVERTER_HI_5V2, width=2)
            self._store(REG_ANALOG_ENABLE, analog_enable)
            self._store(REG_DIGITAL_ENABLE, logic_enable)
            self._store(REG_SAMPLE_ADDRESS, 0, width=3)
            # Soft edge-trigger defaults; timeout still fires (UI trigger not wired).
            self._store(REG_TRIGGER_MASK, 0x7F)
            self._store(REG_TRIGGER_LOGIC, 0x80)
            self._store(REG_TRIGGER_INTRO, 4, width=2)
            self._store(REG_TRIGGER_OUTRO, 4, width=2)
            self._store(REG_SPOCK_OPTION, 0x20)

        self._link.transact(b">")
        self._raise_if_recovered("spock")
        self._link.transact(b"U")
        self._raise_if_recovered("configure")
        self._link.transact(b"D")
        self._raise_if_recovered("trace")
        _code, address = self._wait_trace_complete()
        self._link.flush_pending()
        self._trace_armed = True

        if plan.buffer_mode in (BUFFER_MODE_DUAL, BUFFER_MODE_CHOP_DUAL) and address % 2:
            address -= 1
        start = (address - n) % plan.buffer_width

        channels: list[ChannelSamples] = []
        for dump_i, ch in enumerate(enabled_analog):
            raw = self._dump_raw(
                start=start, chan=dump_i, count=dump_count, buffer_mode=plan.buffer_mode
            )
            span = ch.range_v or 5.2
            # Raw byte 0..255 → voltage across programmed converter span (approx).
            samples = [((b / 255.0) - 0.5) * 2 * span * ch.attenuation for b in raw]
            channels.append(ChannelSamples(id=ch.id, kind="analog", samples=samples))
        if enabled_logic:
            raw = self._dump_raw(
                start=start, chan=DUMP_CHAN_LOGIC, count=n, buffer_mode=plan.buffer_mode
            )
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
