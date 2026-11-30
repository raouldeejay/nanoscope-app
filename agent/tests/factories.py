"""Shared CaptureConfig / ChannelConfig builders for agent tests."""

from __future__ import annotations

from nanoscope_agent.models import CaptureConfig, ChannelConfig


def analog(
    id: str = "A",
    *,
    enabled: bool = True,
    range_v: float = 5.0,
    attenuation: float = 1.0,
) -> ChannelConfig:
    return ChannelConfig(
        id=id,
        kind="analog",
        enabled=enabled,
        range_v=range_v,
        offset_v=0.0,
        scale=1.0,
        attenuation=attenuation,
    )


def logic(id: str = "D0", *, enabled: bool = True) -> ChannelConfig:
    return ChannelConfig(
        id=id,
        kind="logic",
        enabled=enabled,
        range_v=None,
        offset_v=0.0,
        scale=1.0,
        attenuation=1.0,
    )


def capture(
    *channels: ChannelConfig,
    sample_rate_hz: float = 1e6,
    capture_size: int = 64,
) -> CaptureConfig:
    chs = list(channels) if channels else [analog()]
    return CaptureConfig(
        channels=chs,
        sample_rate_hz=sample_rate_hz,
        capture_size=capture_size,
        trigger=None,
    )


def capture_dict(
    *channel_ids: str,
    sample_rate_hz: float = 100_000,
    capture_size: int = 64,
) -> dict:
    """JSON body for TestClient capture/start."""
    channels = []
    for cid in channel_ids or ("A",):
        if cid.startswith("D"):
            channels.append(
                {
                    "id": cid,
                    "kind": "logic",
                    "enabled": True,
                    "range_v": None,
                    "offset_v": 0.0,
                    "scale": 1.0,
                    "attenuation": 1.0,
                }
            )
        else:
            channels.append(
                {
                    "id": cid,
                    "kind": "analog",
                    "enabled": True,
                    "range_v": 5.0,
                    "offset_v": 0.0,
                    "scale": 1.0,
                    "attenuation": 1.0,
                }
            )
    return {
        "channels": channels,
        "sample_rate_hz": sample_rate_hz,
        "capture_size": capture_size,
        "trigger": None,
    }
