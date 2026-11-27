from __future__ import annotations

from dataclasses import dataclass

import serial
import serial.tools.list_ports


class DeviceBusyError(RuntimeError):
    pass


class DeviceOpenError(RuntimeError):
    pass


@dataclass(frozen=True)
class PortInfo:
    path: str
    description: str
    hwid: str


def list_candidate_ports() -> list[PortInfo]:
    ports: list[PortInfo] = []
    for p in serial.tools.list_ports.comports():
        blob = f"{p.device} {p.description} {p.hwid}".lower()
        if any(k in blob for k in ("usb", "ftdi", "0403", "bitscope", "ttyusb", "usbserial")):
            ports.append(PortInfo(path=p.device, description=p.description or "", hwid=p.hwid or ""))
    return ports


class SerialLink:
    def __init__(self, port: serial.Serial) -> None:
        self._port = port

    @classmethod
    def open_path(cls, path: str, baud: int = 1_000_000, timeout: float = 1.0) -> SerialLink:
        try:
            port = serial.Serial(path, baudrate=baud, timeout=timeout, write_timeout=timeout)
        except serial.SerialException as exc:
            msg = str(exc).lower()
            if "busy" in msg or "resource" in msg or "access" in msg or "permission" in msg:
                raise DeviceBusyError(f"serial port busy: {path}: {exc}") from exc
            raise DeviceOpenError(f"cannot open serial port {path}: {exc}") from exc
        port.reset_input_buffer()
        port.reset_output_buffer()
        return cls(port)

    def close(self) -> None:
        if self._port and self._port.is_open:
            self._port.close()

    def drain(self) -> bytes:
        waiting = self._port.in_waiting
        return self._port.read(waiting) if waiting else b""

    def reset(self) -> None:
        """BitScope VM reset: send '!' and read until a trailing '!'."""
        self.drain()
        self.write(b"!")
        buf = bytearray()
        # Allow a couple of seconds of junk before the final ack.
        for _ in range(400):
            chunk = self._port.read(256)
            if chunk:
                buf.extend(chunk)
                if buf.endswith(b"!"):
                    self.drain()
                    return
        raise TimeoutError("timeout waiting for BitScope reset ack '!'")

    def write(self, data: bytes) -> None:
        self._port.write(data)
        self._port.flush()

    def read_exact(self, n: int) -> bytes:
        data = self._port.read(n)
        if len(data) != n:
            raise TimeoutError(f"expected {n} bytes, got {len(data)}")
        return data

    def transact(self, cmd: bytes) -> bytes:
        """Write command bytes and read the echo (same length)."""
        self.write(cmd)
        echo = self.read_exact(len(cmd))
        if echo != cmd:
            raise RuntimeError(f"echo mismatch: sent {cmd!r} got {echo!r}")
        return echo

    def read_until_cr(self, max_bytes: int = 256) -> bytes:
        buf = bytearray()
        while len(buf) < max_bytes:
            b = self._port.read(1)
            if not b:
                raise TimeoutError("timeout waiting for CR-terminated reply")
            if b == b"\r":
                break
            buf.extend(b)
        return bytes(buf)

    def read_replies(self, count: int) -> list[bytes]:
        return [self.read_until_cr() for _ in range(count)]
