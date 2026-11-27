from nanoscope_agent.models import ChannelConfig, GeneratorConfig


def test_channel_config_defaults_roundtrip():
    ch = ChannelConfig(
        id="A",
        kind="analog",
        enabled=True,
        range_v=5.0,
        offset_v=0.0,
        scale=1.0,
        attenuation=10.0,
    )
    assert ch.attenuation == 10.0


def test_generator_config_wave_literal():
    gen = GeneratorConfig(
        enabled=True,
        wave="sine",
        frequency_hz=1000.0,
        amplitude_v=1.0,
        offset_v=0.0,
        symmetry=0.5,
    )
    assert gen.wave == "sine"
