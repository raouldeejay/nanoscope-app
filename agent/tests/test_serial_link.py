from unittest.mock import MagicMock, patch

import pytest
import serial

from nanoscope_agent.backends.protocol.serial_link import (
    DeviceBusyError,
    DeviceOpenError,
    SerialLink,
    list_candidate_ports,
)


def test_list_candidate_ports_includes_usb_like():
    fake = MagicMock()
    fake.device = "/dev/cu.usbserial-ABC"
    fake.description = "FTDI"
    fake.hwid = "USB VID:PID=0403:6001"
    with patch("nanoscope_agent.backends.protocol.serial_link.serial.tools.list_ports.comports", return_value=[fake]):
        ports = list_candidate_ports()
    assert any(p.path == "/dev/cu.usbserial-ABC" for p in ports)


def test_echo_handshake():
    port = MagicMock()
    port.read.side_effect = [b"?", b"BS10\r"]
    port.write.return_value = 1
    link = SerialLink(port)
    echo = link.transact(b"?")
    assert echo == b"?"
    port.write.assert_called_with(b"?")


def test_busy_raises_device_busy_error():
    with patch(
        "nanoscope_agent.backends.protocol.serial_link.serial.Serial",
        side_effect=serial.SerialException("Resource busy"),
    ):
        with pytest.raises(DeviceBusyError):
            SerialLink.open_path("/dev/cu.usbserial-fake")


def test_open_error_wraps_other_failures():
    with patch(
        "nanoscope_agent.backends.protocol.serial_link.serial.Serial",
        side_effect=serial.SerialException("No such file"),
    ):
        with pytest.raises(DeviceOpenError):
            SerialLink.open_path("/dev/cu.missing")


def test_read_exact_assembles_partial_chunks():
    """pyserial read(n) may return early on timeout; large dumps need a loop."""
    port = MagicMock()
    port.read.side_effect = [b"abc", b"defg", b"h"]
    link = SerialLink(port)
    assert link.read_exact(8) == b"abcdefgh"
    assert port.read.call_count == 3


def test_read_exact_timeout_reports_bytes_so_far():
    port = MagicMock()
    port.read.side_effect = [b"xx", b""]
    link = SerialLink(port)
    with pytest.raises(TimeoutError, match="expected 10 bytes, got 2"):
        link.read_exact(10)
