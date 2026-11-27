from __future__ import annotations

from nanoscope_agent.backends.base import DeviceBackend
from nanoscope_agent.models import GeneratorConfig


class GeneratorController:
    """Applies generator settings without stopping capture."""

    def __init__(self, backend: DeviceBackend) -> None:
        self._backend = backend
        self._config = GeneratorConfig()
        self._supported = True

    @property
    def config(self) -> GeneratorConfig:
        return self._config

    @property
    def supported(self) -> bool:
        return self._supported

    async def apply(self, config: GeneratorConfig) -> tuple[GeneratorConfig, bool]:
        try:
            applied = await self._backend.set_generator(config)
            self._config = applied
            self._supported = True
            return applied, True
        except NotImplementedError:
            self._config = config
            self._supported = False
            return config, False
