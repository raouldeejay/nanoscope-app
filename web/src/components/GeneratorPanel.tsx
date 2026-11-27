import { setGenerator } from "../api/client";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

interface Props {
  compact?: boolean;
}

export function GeneratorPanel({ compact = false }: Props) {
  const gen = useInstrumentStore((s) => s.generator);
  const supported = useInstrumentStore((s) => s.generatorSupported);
  const message = useInstrumentStore((s) => s.generatorMessage);
  const connection = useInstrumentStore((s) => s.connection);

  async function apply(next: typeof gen) {
    patchStore({ generator: next });
    if (connection === "disconnected" || connection === "connecting") return;
    try {
      const res = await setGenerator(next);
      patchStore({
        generator: res.applied,
        generatorSupported: res.supported,
        generatorMessage: res.message,
      });
    } catch (e) {
      patchStore({ error: String(e) });
    }
  }

  return (
    <section className="panel">
      <h3>{compact ? "Gen" : "Waveform Generator"}</h3>
      <label className="row">
        <span>Enable</span>
        <input
          type="checkbox"
          checked={gen.enabled}
          onChange={(e) => apply({ ...getStore().generator, enabled: e.target.checked })}
        />
      </label>
      {!compact || gen.enabled ? (
        <>
          <label className="row">
            Wave
            <select
              value={gen.wave}
              onChange={(e) =>
                apply({
                  ...getStore().generator,
                  wave: e.target.value as typeof gen.wave,
                })
              }
            >
              <option value="sine">sine</option>
              <option value="ramp">ramp</option>
              <option value="step">step</option>
              <option value="exponent">exponent</option>
            </select>
          </label>
          <label className="row">
            Freq (Hz)
            <input
              type="number"
              value={gen.frequency_hz}
              onChange={(e) =>
                apply({ ...getStore().generator, frequency_hz: Number(e.target.value) })
              }
            />
          </label>
          {!compact ? (
            <>
              <label className="row">
                Amp (V)
                <input
                  type="number"
                  step="0.1"
                  value={gen.amplitude_v}
                  onChange={(e) =>
                    apply({ ...getStore().generator, amplitude_v: Number(e.target.value) })
                  }
                />
              </label>
              <label className="row">
                Offset
                <input
                  type="number"
                  step="0.1"
                  value={gen.offset_v}
                  onChange={(e) =>
                    apply({ ...getStore().generator, offset_v: Number(e.target.value) })
                  }
                />
              </label>
            </>
          ) : null}
        </>
      ) : null}
      {supported === false ? (
        <p className="warn">{message ?? "Generator not supported on this backend"}</p>
      ) : null}
    </section>
  );
}
