from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.capture.session import CaptureSession
from nanoscope_agent.generator.controller import GeneratorController
from nanoscope_agent.models import (
    CaptureConfig,
    DeviceInfo,
    DeviceStatus,
    Frame,
    GeneratorConfig,
    HealthResponse,
    OpenDeviceRequest,
)

router = APIRouter()


def _state(request: Request):
    return request.app.state


async def _teardown_device(state) -> None:
    """Stop recorder + capture and release the backend (open/close share this)."""
    recorder = getattr(state, "recorder", None)
    if recorder is not None and getattr(recorder, "recording", False):
        await recorder.stop()
    if state.session is not None and state.session.state == "running":
        await state.session.stop()
    if state.backend is not None:
        await state.backend.close()
        state.backend = None
        state.session = None
        state.generator = None


class CaptureStartResponse(BaseModel):
    state: str
    applied: CaptureConfig
    warnings: list[str]


class CaptureStatusResponse(BaseModel):
    state: str
    error: str | None = None
    mode: str = "frame"


class RecordStartRequest(BaseModel):
    path: str | None = None


class RecordStatusResponse(BaseModel):
    recording: bool
    path: str | None = None
    frames: int = 0
    bytes: int = 0
    started_at: float | None = None
    stopped_at: float | None = None
    error: str | None = None


class CaptureSingleResponse(BaseModel):
    state: str
    applied: CaptureConfig
    warnings: list[str]
    frame: Frame


class GeneratorResponse(BaseModel):
    applied: GeneratorConfig
    supported: bool
    message: str | None = None


@router.get("/health", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    presence = getattr(_state(request), "ui_presence", None)
    app_mode = bool(getattr(presence, "app_mode", False))
    return HealthResponse(ok=True, app_mode=app_mode)


@router.get("/device", response_model=DeviceStatus)
async def device_status(request: Request) -> DeviceStatus:
    backend = _state(request).backend
    if backend is None:
        return DeviceStatus(connected=False)
    return await backend.get_status()


@router.post("/device/open", response_model=DeviceInfo)
async def device_open(body: OpenDeviceRequest, request: Request) -> DeviceInfo:
    state = _state(request)
    await _teardown_device(state)

    if body.backend == "simulator":
        backend = SimulatorBackend()
    elif body.backend == "protocol":
        from nanoscope_agent.backends.protocol.bs10 import ProtocolBackend

        backend = ProtocolBackend(port=body.port)
    else:
        raise HTTPException(status_code=400, detail=f"unknown backend: {body.backend}")

    try:
        info = await backend.open()
    except Exception as exc:
        from nanoscope_agent.backends.protocol.serial_link import (
            DeviceBusyError,
            DeviceOpenError,
        )

        if isinstance(exc, DeviceBusyError):
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if isinstance(exc, DeviceOpenError):
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    state.backend = backend
    state.session = CaptureSession(backend)
    state.generator = GeneratorController(backend)
    return info


@router.post("/device/close", response_model=DeviceStatus)
async def device_close(request: Request) -> DeviceStatus:
    await _teardown_device(_state(request))
    return DeviceStatus(connected=False)


def _require_session(request: Request) -> CaptureSession:
    session = _state(request).session
    if session is None:
        raise HTTPException(status_code=400, detail="device not open")
    return session


@router.post("/capture/start", response_model=CaptureStartResponse)
async def capture_start(config: CaptureConfig, request: Request) -> CaptureStartResponse:
    session = _require_session(request)
    applied, warnings = await session.start(config, mode="frame")
    return CaptureStartResponse(state=session.state, applied=applied, warnings=warnings)


@router.post("/capture/stream/start", response_model=CaptureStartResponse)
async def capture_stream_start(config: CaptureConfig, request: Request) -> CaptureStartResponse:
    """Soft stream: same capture loop as Run, marked mode=stream for the UI.

    Prefers a small Size so dump+JSON stay fast (display FPS). Use Frame mode
    when you want the full buffer / Max Size fidelity.
    """
    session = _require_session(request)
    stream_cfg = config
    if config.capture_size > 256:
        stream_cfg = config.model_copy(update={"capture_size": 256})
    applied, warnings = await session.start(stream_cfg, mode="stream")
    if config.capture_size != applied.capture_size:
        warnings = [
            *warnings,
            f"stream capture_size using {applied.capture_size} for refresh rate "
            f"(requested {config.capture_size}; use Frame for full Size)",
        ]
    return CaptureStartResponse(state=session.state, applied=applied, warnings=warnings)


@router.post("/capture/stop", response_model=CaptureStatusResponse)
async def capture_stop(request: Request) -> CaptureStatusResponse:
    session = _require_session(request)
    await session.stop()
    return CaptureStatusResponse(state=session.state, error=session.error, mode=session.mode)


@router.post("/capture/single", response_model=CaptureSingleResponse)
async def capture_single(config: CaptureConfig, request: Request) -> CaptureSingleResponse:
    session = _require_session(request)
    applied, warnings, frame = await session.single(config)
    return CaptureSingleResponse(
        state=session.state, applied=applied, warnings=warnings, frame=frame
    )


@router.get("/capture/status", response_model=CaptureStatusResponse)
async def capture_status(request: Request) -> CaptureStatusResponse:
    session = _require_session(request)
    return CaptureStatusResponse(state=session.state, error=session.error, mode=session.mode)


@router.post("/capture/record/start", response_model=RecordStatusResponse)
async def record_start(
    request: Request,
    body: RecordStartRequest | None = None,
) -> RecordStatusResponse:
    session = _require_session(request)
    recorder = _state(request).recorder
    path = Path(body.path).expanduser() if body and body.path else None
    status = await recorder.start(session, path)
    return RecordStatusResponse(**status.as_dict())


@router.post("/capture/record/stop", response_model=RecordStatusResponse)
async def record_stop(request: Request) -> RecordStatusResponse:
    recorder = _state(request).recorder
    status = await recorder.stop()
    return RecordStatusResponse(**status.as_dict())


@router.get("/capture/record/status", response_model=RecordStatusResponse)
async def record_status(request: Request) -> RecordStatusResponse:
    recorder = _state(request).recorder
    status = recorder.status()
    return RecordStatusResponse(**status.as_dict())


@router.post("/generator", response_model=GeneratorResponse)
async def set_generator(config: GeneratorConfig, request: Request) -> GeneratorResponse:
    state = _state(request)
    if state.generator is None:
        raise HTTPException(status_code=400, detail="device not open")
    applied, supported = await state.generator.apply(config)
    message = None if supported else "waveform generator not supported on this backend yet"
    return GeneratorResponse(applied=applied, supported=supported, message=message)


@router.get("/generator", response_model=GeneratorResponse)
async def get_generator(request: Request) -> GeneratorResponse:
    state = _state(request)
    if state.generator is None:
        raise HTTPException(status_code=400, detail="device not open")
    return GeneratorResponse(
        applied=state.generator.config,
        supported=state.generator.supported,
    )
