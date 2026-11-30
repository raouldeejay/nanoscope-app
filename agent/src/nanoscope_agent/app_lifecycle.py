from __future__ import annotations

import asyncio


class UiPresence:
    """Tracks browser UI clients; in app_mode signals exit when the last one leaves."""

    def __init__(self, *, app_mode: bool = False, grace_s: float = 0.5) -> None:
        self.app_mode = app_mode
        self.grace_s = grace_s
        self._count = 0
        self._lock = asyncio.Lock()
        self.should_exit = asyncio.Event()
        self._exit_task: asyncio.Task[None] | None = None

    @property
    def client_count(self) -> int:
        return self._count

    async def connect(self) -> None:
        async with self._lock:
            self._count += 1
            if self._exit_task is not None:
                self._exit_task.cancel()
                self._exit_task = None
            self.should_exit.clear()

    async def disconnect(self) -> None:
        async with self._lock:
            self._count = max(0, self._count - 1)
            if self._count == 0 and self.app_mode:
                if self._exit_task is not None:
                    self._exit_task.cancel()
                self._exit_task = asyncio.create_task(self._arm_exit())

    async def _arm_exit(self) -> None:
        try:
            await asyncio.sleep(self.grace_s)
            async with self._lock:
                if self._count == 0 and self.app_mode:
                    self.should_exit.set()
        except asyncio.CancelledError:
            return
