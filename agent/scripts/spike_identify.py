#!/usr/bin/env python3
"""Hardware spike: list FTDI ports, open BitScope, print revision + one analog frame."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from nanoscope_agent.backends.protocol.bs10 import ProtocolBackend
from nanoscope_agent.backends.protocol.serial_link import list_candidate_ports
from nanoscope_agent.models import CaptureConfig, ChannelConfig


async def main() -> int:
    ports = list_candidate_ports()
    print("Candidate ports:")
    for p in ports:
        print(f"  {p.path}  {p.description}  {p.hwid}")
    if not ports:
        print("NO DEVICE: plug in the BitScope Nano (FTDI) and close other BitScope apps.")
        return 2

    backend = ProtocolBackend(port=ports[0].path)
    try:
        info = await backend.open()
        print(f"Opened: {info}")
        await backend.configure(
            CaptureConfig(
                channels=[
                    ChannelConfig(
                        id="A",
                        kind="analog",
                        enabled=True,
                        range_v=5.0,
                        offset_v=0.0,
                        scale=1.0,
                        attenuation=1.0,
                    )
                ],
                sample_rate_hz=1e6,
                capture_size=256,
                trigger=None,
            )
        )
        frame = await backend.capture_frame()
        ch = frame.channels[0]
        print(f"Frame: n={len(ch.samples)} dt={frame.dt:.3e}s min={min(ch.samples):.3f} max={max(ch.samples):.3f}")
        print("SPIKE OK")
        return 0
    except Exception as exc:
        print(f"SPIKE FAILED: {exc}")
        return 1
    finally:
        await backend.close()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
