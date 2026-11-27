from nanoscope_agent.backends.protocol.bytecode import encode_register_store, hex_byte


def test_hex_byte():
    assert hex_byte(0) == "00"
    assert hex_byte(184) == "b8"


def test_encode_register_store():
    # Program value 184 to register 0x45 → "45@b8s"
    assert encode_register_store(0x45, bytes([184])) == b"45@b8s"
