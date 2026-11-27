import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

export function TimebasePanel() {
  const rate = useInstrumentStore((s) => s.capture.sample_rate_hz);
  const size = useInstrumentStore((s) => s.capture.capture_size);
  const vdiv = useInstrumentStore((s) => s.voltsPerDiv);

  return (
    <section className="panel">
      <h3>Timebase</h3>
      <label className="row">
        Rate (Hz)
        <input
          type="number"
          value={rate}
          onChange={(e) =>
            patchStore({
              capture: { ...getStore().capture, sample_rate_hz: Number(e.target.value) },
            })
          }
        />
      </label>
      <label className="row">
        Size
        <input
          type="number"
          value={size}
          onChange={(e) =>
            patchStore({
              capture: { ...getStore().capture, capture_size: Number(e.target.value) },
            })
          }
        />
      </label>
      <label className="row">
        V/div
        <input
          type="number"
          step="0.1"
          value={vdiv}
          onChange={(e) => patchStore({ voltsPerDiv: Number(e.target.value) })}
        />
      </label>
    </section>
  );
}
