from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from typing import Literal

from nanoscope_agent.backends.base import DeviceBackend
from nanoscope_agent.models import (
    MIN_SAMPLE_RATE_HZ,
    CaptureConfig,
    Frame,
)


class CaptureSession:
    def __init__(self, backend: DeviceBackend) -> None:
        self._backend = backend
        self._state: Literal["idle", "running", "error"] = "idle"
        self._mode: Literal["frame", "stream"] = "frame"
        self._task: asyncio.Task | None = None
        self._subscribers: list[asyncio.Queue[Frame | None]] = []
        self._lock = asyncio.Lock()
        self._error: str | None = None

    @property
    def state(self) -> Literal["idle", "running", "error"]:
        return self._state

    @property
    def mode(self) -> Literal["frame", "stream"]:
        return self._mode

    @property
    def error(self) -> str | None:
        return self._error

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    async def _configure(self, config: CaptureConfig) -> tuple[CaptureConfig, list[str]]:
        warnings: list[str] = []
        if config.sample_rate_hz < MIN_SAMPLE_RATE_HZ:
            warnings.append(
                f"sample_rate_hz clamped from {config.sample_rate_hz} to {MIN_SAMPLE_RATE_HZ}"
            )
        applied = await self._backend.configure(config)
        if applied.sample_rate_hz != config.sample_rate_hz and not warnings:
            warnings.append(
                f"sample_rate_hz clamped from {config.sample_rate_hz} to {applied.sample_rate_hz}"
            )
        if applied.capture_size != config.capture_size:
            warnings.append(
                f"capture_size clamped from {config.capture_size} to {applied.capture_size}"
            )
        return applied, warnings

    async def start(
        self,
        config: CaptureConfig,
        *,
        mode: Literal["frame", "stream"] = "frame",
    ) -> tuple[CaptureConfig, list[str]]:
        async with self._lock:
            if self._state == "running":
                await self._stop_unlocked()
            applied, warnings = await self._configure(config)
            self._error = None
            self._mode = mode
            self._state = "running"
            self._task = asyncio.create_task(self._run_loop())
            return applied, warnings

    async def single(self, config: CaptureConfig) -> tuple[CaptureConfig, list[str], Frame]:
        """One-shot capture without starting the continuous run loop."""
        async with self._lock:
            if self._state == "running":
                await self._stop_unlocked()
            applied, warnings = await self._configure(config)
            self._error = None
            frame = await self._backend.capture_frame()
            self._state = "idle"
            return applied, warnings, frame

    async def stop(self) -> None:
        async with self._lock:
            await self._stop_unlocked()

    async def _stop_unlocked(self) -> None:
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        self._state = "idle"
        self._mode = "frame"
        await self._publish(None)

    async def subscribe(self) -> AsyncIterator[Frame]:
        queue: asyncio.Queue[Frame | None] = asyncio.Queue(maxsize=8)
        self._subscribers.append(queue)
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield item
        finally:
            if queue in self._subscribers:
                self._subscribers.remove(queue)

    async def _publish(self, frame: Frame | None) -> None:
        dead: list[asyncio.Queue[Frame | None]] = []
        for queue in self._subscribers:
            try:
                if queue.full():
                    try:
                        queue.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                queue.put_nowait(frame)
            except Exception:
                dead.append(queue)
        for queue in dead:
            if queue in self._subscribers:
                self._subscribers.remove(queue)

    @staticmethod
    def _transient_capture_error(exc: BaseException) -> bool:
        if isinstance(exc, (TimeoutError, ConnectionError)):
            return True
        msg = str(exc).lower()
        return (
            "timeout" in msg
            or "vm reset" in msg
            or ("expected" in msg and "bytes" in msg)
        )

    async def _run_loop(self) -> None:
        # No artificial FPS cap — refresh is limited by USB dump / sim cost only.
        # UI coalesces to display refresh; Stream uses a smaller Size for cadence.
        transient_streak = 0
        try:
            while True:
                try:
                    frame = await self._backend.capture_frame()
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    if self._transient_capture_error(exc) and transient_streak < 5:
                        transient_streak += 1
                        recover = getattr(self._backend, "recover_capture", None)
                        if recover is not None:
                            await recover()
                        await asyncio.sleep(0.05 * transient_streak)
                        continue
                    self._state = "error"
                    self._error = str(exc)
                    await self._publish(None)
                    return
                transient_streak = 0
                self._error = None
                await self._publish(frame)
                await asyncio.sleep(0)
        except asyncio.CancelledError:
            raise
