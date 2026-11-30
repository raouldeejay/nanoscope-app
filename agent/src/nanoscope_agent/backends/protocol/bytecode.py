from __future__ import annotations


def hex_byte(value: int) -> str:
    return f"{value & 0xFF:02x}"


def encode_register_store(address: int, data: bytes) -> bytes:
    """Encode BitScope register store command (ASCII).

    Single byte: ``45@b8s`` stores 0xb8 at register 0x45.
    Multi-byte: one single-byte store per address (``1c@e0s1d@2es``).

    Chained ``n`` writes (``1c@e0n2es``) are documented but unreliable on BS10
    when the same U16 pattern is programmed into two registers in one capture
    (TRACE_OUTRO + DUMP_COUNT both 12000 → short ADC dumps).
    """
    if not data:
        raise ValueError("data must be non-empty")
    if len(data) == 1:
        byte = data[0]
        payload = "[" if byte == 0 else hex_byte(byte)
        return f"{address & 0xFF:02x}@{payload}s".encode("ascii")
    parts: list[bytes] = []
    for i, byte in enumerate(data):
        parts.append(encode_register_store((address + i) & 0xFF, bytes([byte])))
    return b"".join(parts)
