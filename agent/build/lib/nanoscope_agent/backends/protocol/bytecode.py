from __future__ import annotations


def hex_byte(value: int) -> str:
    return f"{value & 0xFF:02x}"


def encode_register_store(address: int, data: bytes) -> bytes:
    """Encode BitScope register store command (ASCII).

    Single byte: ``45@b8s`` stores 0xb8 at register 0x45.
    Multi-byte: address then ``n``-stepped data bytes, then ``s``.
    """
    if not data:
        raise ValueError("data must be non-empty")
    if len(data) == 1:
        return f"{address:02x}@{hex_byte(data[0])}s".encode("ascii")
    cmd = f"{address:02x}@"
    for i, byte in enumerate(data):
        if i:
            cmd += "n"
        cmd += "[" if byte == 0 else f"{byte:02x}"
    cmd += "s"
    return cmd.encode("ascii")
