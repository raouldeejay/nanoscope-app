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
        # Set when echo recovery issued a VM reset (registers cold afterward).
        self.recovered_reset = False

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

    def flush_pending(self) -> bytes:
        """Read whatever is waiting now; no settle sleep (hot path)."""
        waiting = self._port.in_waiting
        if not waiting:
            return b""
        return self._port.read(waiting)

    def drain(self, settle_s: float = 0.05) -> bytes:
        """Read and discard pending input, waiting briefly for FTDI lag.

        Each call blocks at least `settle_s` when the buffer stays empty, so
        keep settles short on the capture hot path (frame refresh rate).
        """
        import time

        if settle_s <= 0:
            return self.flush_pending()

        buf = bytearray()
        deadline = time.monotonic() + settle_s
        while True:
            waiting = self._port.in_waiting
            if waiting:
                buf.extend(self._port.read(waiting))
                deadline = time.monotonic() + settle_s
            elif time.monotonic() >= deadline:
                break
            else:
                time.sleep(0.001)
        return bytes(buf)

    def reset(self) -> None:
        """BitScope VM reset: send '!' and read until a trailing '!'."""
        self.drain(settle_s=0.02)
        self.write(b"!")
        buf = bytearray()
        # Allow a couple of seconds of junk before the final ack.
        for _ in range(400):
            chunk = self._port.read(256)
            if chunk:
                buf.extend(chunk)
                if buf.endswith(b"!"):
                    self.drain(settle_s=0.02)
                    return
        raise TimeoutError("timeout waiting for BitScope reset ack '!'")

    def write(self, data: bytes) -> None:
        self._port.write(data)
        self._port.flush()

    def read_exact(self, n: int) -> bytes:
        """Read exactly `n` bytes, reassembling pyserial partial reads.

        With a port timeout, ``Serial.read(n)`` may return early with fewer
        bytes (large ADC dumps). Keep reading until full or a silent timeout.
        """
        if n <= 0:
            return b""
        buf = bytearray()
        while len(buf) < n:
            chunk = self._port.read(n - len(buf))
            if not chunk:
                raise TimeoutError(f"expected {n} bytes, got {len(buf)}")
            buf.extend(chunk)
        return bytes(buf)

    def transact(self, cmd: bytes, *, recover: bool = True) -> bytes:
        """Write command bytes and read the echo (same length).

        On mismatch (usually leftover dump bytes after a desync), drain + VM
        reset once and retry so continuous capture can recover.
        """
        self.write(cmd)
        echo = self.read_exact(len(cmd))
        if echo == cmd:
            return echo
        if not recover:
            raise RuntimeError(f"echo mismatch: sent {cmd!r} got {echo!r}")
        # Desync: leftover ADC dump / dual opener noise. Resync the VM.
        self.drain(settle_s=0.08)
        try:
            self.reset()
        except Exception:
            self.drain(settle_s=0.08)
        self.recovered_reset = True
        self.write(cmd)
        echo2 = self.read_exact(len(cmd))
        if echo2 != cmd:
            raise RuntimeError(
                f"echo mismatch: sent {cmd!r} got {echo!r} "
                f"(retry after reset got {echo2!r})"
            )
        return echo2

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
