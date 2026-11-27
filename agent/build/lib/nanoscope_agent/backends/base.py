from __future__ import annotations

from typing import Protocol, runtime_checkable

from nanoscope_agent.models import (
    CaptureConfig,
    DeviceInfo,
    DeviceStatus,
    Frame,
    GeneratorConfig,
)


@runtime_checkable
class DeviceBackend(Protocol):
    async def open(self) -> DeviceInfo: ...

    async def close(self) -> None: ...

    async def configure(self, config: CaptureConfig) -> CaptureConfig: ...

    async def capture_frame(self) -> Frame: ...

    async def set_generator(self, config: GeneratorConfig) -> GeneratorConfig: ...

    async def get_status(self) -> DeviceStatus: ...
