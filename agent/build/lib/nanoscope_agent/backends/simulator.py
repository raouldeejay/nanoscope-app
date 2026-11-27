from __future__ import annotations

import math
import time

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


class SimulatorBackend:
    def __init__(self) -> None:
        self._open = False
        self._config: CaptureConfig | None = None
        self._generator = GeneratorConfig()
        self._info = DeviceInfo(id="sim-0", name="Nanoscope Simulator", backend="simulator")
        self._phase = 0.0

    async def open(self) -> DeviceInfo:
        self._open = True
        return self._info

    async def close(self) -> None:
        self._open = False
        self._config = None

    async def configure(self, config: CaptureConfig) -> CaptureConfig:
        if not self._open:
            raise RuntimeError("device not open")
        size = max(MIN_CAPTURE_SIZE, min(MAX_CAPTURE_SIZE, int(config.capture_size)))
        rate = max(MIN_SAMPLE_RATE_HZ, float(config.sample_rate_hz))
        applied = config.model_copy(
            update={"capture_size": size, "sample_rate_hz": rate}
        )
        self._config = applied
        return applied

    async def capture_frame(self) -> Frame:
        if not self._open or self._config is None:
            raise RuntimeError("device not configured")
        cfg = self._config
        dt = 1.0 / cfg.sample_rate_hz
        t0 = time.time()
        channels: list[ChannelSamples] = []
        freq = self._generator.frequency_hz if self._generator.enabled else 1000.0
        amp = self._generator.amplitude_v if self._generator.enabled else 1.0
        offset = self._generator.offset_v if self._generator.enabled else 0.0

        for ch in cfg.channels:
            if not ch.enabled:
                continue
            if ch.kind == "analog":
                samples: list[float] = []
                for i in range(cfg.capture_size):
                    t = self._phase + i * dt
                    samples.append(offset + amp * math.sin(2 * math.pi * freq * t))
                channels.append(ChannelSamples(id=ch.id, kind="analog", samples=samples))
            else:
                logic: list[int] = []
                period = max(1, int(cfg.sample_rate_hz / (2 * freq)))
                for i in range(cfg.capture_size):
                    logic.append(1 if ((i + int(self._phase * cfg.sample_rate_hz)) // period) % 2 else 0)
                channels.append(ChannelSamples(id=ch.id, kind="logic", samples=logic))

        self._phase += cfg.capture_size * dt
        return Frame(t0=t0, dt=dt, channels=channels)

    async def set_generator(self, config: GeneratorConfig) -> GeneratorConfig:
        self._generator = config
        return self._generator

    async def get_status(self) -> DeviceStatus:
        return DeviceStatus(
            connected=self._open,
            backend="simulator" if self._open else None,
            device=self._info if self._open else None,
        )
