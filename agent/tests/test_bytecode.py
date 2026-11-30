from nanoscope_agent.backends.protocol.bytecode import encode_register_store, hex_byte


def test_hex_byte():
    assert hex_byte(0) == "00"
    assert hex_byte(184) == "b8"


def test_encode_register_store():
    # Program value 184 to register 0x45 → "45@b8s"
    assert encode_register_store(0x45, bytes([184])) == b"45@b8s"


def test_encode_register_store_u16_uses_per_byte_commands():
    """Chained `n` multi-writes mis-program when the same pattern is reused
    (e.g. TRACE_OUTRO then DUMP_COUNT both 12000 = e0 2e → short dumps).
    Emit one single-byte store per address instead.
    """
    data = (12000).to_bytes(2, "little")  # e0 2e
    assert encode_register_store(0x1C, data) == b"1c@e0s1d@2es"
    assert encode_register_store(0x2A, data) == b"2a@e0s2b@2es"


def test_encode_register_store_zero_byte_uses_bracket():
    assert encode_register_store(0x14, (1).to_bytes(2, "little")) == b"14@01s15@[s"
