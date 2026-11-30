from __future__ import annotations

import asyncio
import json
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, TextIO

from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.models import Frame


@dataclass
class RecordStatus:
    recording: bool
    path: str | None = None
    frames: int = 0
    bytes: int = 0
    started_at: float | None = None
    stopped_at: float | None = None
    error: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


class FrameRecorder:
    """Appends CaptureSession frames to a JSONL file on the host."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._task: asyncio.Task[None] | None = None
        self._path: Path | None = None
        self._frames = 0
        self._bytes = 0
        self._started_at: float | None = None
        self._stopped_at: float | None = None
        self._error: str | None = None
        self._recording = False

    @property
    def recording(self) -> bool:
        return self._recording

    def status(self) -> RecordStatus:
        return RecordStatus(
            recording=self._recording,
            path=str(self._path) if self._path else None,
            frames=self._frames,
            bytes=self._bytes,
            started_at=self._started_at,
            stopped_at=self._stopped_at,
            error=self._error,
        )

    async def start(self, session: CaptureSession, path: Path | None = None) -> RecordStatus:
        async with self._lock:
            if self._recording:
                return self.status()
            out = path or _default_record_path()
            out.parent.mkdir(parents=True, exist_ok=True)
            self._path = out
            self._frames = 0
            self._bytes = 0
            self._started_at = time.time()
            self._stopped_at = None
            self._error = None
            self._recording = True
            self._task = asyncio.create_task(self._run(session, out))
            return self.status()

    async def stop(self) -> RecordStatus:
        async with self._lock:
            self._recording = False
            task = self._task
            self._task = None
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        self._stopped_at = time.time()
        return self.status()

    async def _run(self, session: CaptureSession, path: Path) -> None:
        seq = 0
        fh: TextIO | None = None
        try:
            fh = path.open("a", encoding="utf-8")
            async for frame in session.subscribe():
                if not self._recording:
                    break
                line = _frame_to_jsonl(frame, seq) + "\n"
                fh.write(line)
                self._frames += 1
                self._bytes += len(line.encode("utf-8"))
                seq += 1
        except asyncio.CancelledError:
            # stop() already cleared the flag; don't treat task teardown as idle.
            raise
        except Exception as exc:
            self._error = str(exc)
            self._recording = False
        else:
            # Subscribe ended (session published None / stop) — clear stuck "recording".
            self._recording = False
        finally:
            if fh is not None:
                fh.close()
            if self._stopped_at is None and not self._recording:
                self._stopped_at = time.time()
            if self._task is asyncio.current_task():
                self._task = None


def _default_record_path() -> Path:
    stamp = time.strftime("%Y%m%d-%H%M%S")
    base = Path.home() / "Documents" / "nanoscope-recordings"
    return base / f"capture-{stamp}.jsonl"


def _frame_to_jsonl(frame: Frame, seq: int) -> str:
    payload = frame.model_dump()
    payload["seq"] = seq
    return json.dumps(payload, separators=(",", ":"))
