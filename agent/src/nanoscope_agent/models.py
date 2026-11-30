from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ChannelConfig(BaseModel):
    id: str
    kind: Literal["analog", "logic"]
    enabled: bool
    range_v: float | None = None
    offset_v: float = 0.0
    scale: float = 1.0
    attenuation: float = 1.0


class TriggerConfig(BaseModel):
    source: str
    edge: Literal["rising", "falling", "level"]
    level_v: float | None = None
    mode: Literal["auto", "normal", "single"] = "auto"


class CaptureConfig(BaseModel):
    channels: list[ChannelConfig]
    sample_rate_hz: float
    capture_size: int
    trigger: TriggerConfig | None = None


class GeneratorConfig(BaseModel):
    enabled: bool = False
    wave: Literal["sine", "ramp", "step", "exponent"] = "sine"
    frequency_hz: float = 1000.0
    amplitude_v: float = 1.0
    offset_v: float = 0.0
    symmetry: float = 0.5


class ChannelSamples(BaseModel):
    id: str
    kind: Literal["analog", "logic"]
    samples: list[float] | list[int]


class Frame(BaseModel):
    t0: float
    dt: float
    channels: list[ChannelSamples]


class DeviceInfo(BaseModel):
    id: str
    name: str
    backend: str


class DeviceStatus(BaseModel):
    connected: bool
    backend: str | None = None
    device: DeviceInfo | None = None
    message: str | None = None


class OpenDeviceRequest(BaseModel):
    backend: Literal["simulator", "protocol"] = "simulator"
    port: str | None = None


class HealthResponse(BaseModel):
    ok: bool = True
    app_mode: bool = False


MAX_CAPTURE_SIZE = 12 * 1024  # BS10 single-buffer SRAM
MIN_CAPTURE_SIZE = 1
MIN_SAMPLE_RATE_HZ = 1.0
