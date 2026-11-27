from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from nanoscope_agent.backends.simulator import SimulatorBackend
from nanoscope_agent.models import DeviceInfo, DeviceStatus, HealthResponse, OpenDeviceRequest

router = APIRouter()


def _state(request: Request):
    return request.app.state


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(ok=True)


@router.get("/device", response_model=DeviceStatus)
async def device_status(request: Request) -> DeviceStatus:
    backend = _state(request).backend
    if backend is None:
        return DeviceStatus(connected=False)
    return await backend.get_status()


@router.post("/device/open", response_model=DeviceInfo)
async def device_open(body: OpenDeviceRequest, request: Request) -> DeviceInfo:
    state = _state(request)
    if state.backend is not None:
        await state.backend.close()
        state.backend = None

    if body.backend == "simulator":
        backend = SimulatorBackend()
    elif body.backend == "protocol":
        raise HTTPException(
            status_code=501,
            detail="protocol backend not implemented yet",
        )
    else:
        raise HTTPException(status_code=400, detail=f"unknown backend: {body.backend}")

    info = await backend.open()
    state.backend = backend
    return info


@router.post("/device/close", response_model=DeviceStatus)
async def device_close(request: Request) -> DeviceStatus:
    state = _state(request)
    if state.backend is not None:
        await state.backend.close()
        state.backend = None
    return DeviceStatus(connected=False)
