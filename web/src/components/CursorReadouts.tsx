import {
  deltaTime,
  deltaVoltage,
  frequencyFromDelta,
  peakToPeak,
  type CursorState,
} from "../measurements";
import type { Frame } from "../api/types";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

interface Props {
  frame: Frame | null;
}

export function CursorReadouts({ frame }: Props) {
  const cursors = useInstrumentStore((s) => s.cursors);
  const capture = useInstrumentStore((s) => s.capture);
  const analog = frame?.channels.find((c) => c.kind === "analog" && c.id === "A");
  const chA = capture.channels.find((c) => c.id === "A");
  const atten = chA?.attenuation ?? 1;
  const n = analog?.samples.length ?? capture.capture_size;
  const dt = frame?.dt ?? 1 / capture.sample_rate_hz;
  const dT = deltaTime(cursors, n, dt);
  const freq = frequencyFromDelta(dT);
  const dV = deltaVoltage(cursors, atten);
  const vpp = analog ? peakToPeak(analog.samples, atten) : null;

  function setCursor(partial: Partial<CursorState>) {
    patchStore({ cursors: { ...getStore().cursors, ...partial } });
  }

  return (
    <section className="panel">
      <h3>Cursors</h3>
      <label className="row">
        T1
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={cursors.t1}
          onChange={(e) => setCursor({ t1: Number(e.target.value) })}
        />
      </label>
      <label className="row">
        T2
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={cursors.t2}
          onChange={(e) => setCursor({ t2: Number(e.target.value) })}
        />
      </label>
      <label className="row">
        V1
        <input
          type="number"
          step={0.1}
          value={cursors.v1}
          onChange={(e) => setCursor({ v1: Number(e.target.value) })}
        />
      </label>
      <label className="row">
        V2
        <input
          type="number"
          step={0.1}
          value={cursors.v2}
          onChange={(e) => setCursor({ v2: Number(e.target.value) })}
        />
      </label>
      <div className="readouts">
        <div>
          Δt <strong>{dT.toExponential(3)} s</strong>
        </div>
        <div>
          1/Δt <strong>{freq == null ? "—" : `${freq.toFixed(1)} Hz`}</strong>
        </div>
        <div>
          ΔV <strong>{dV.toFixed(3)} V</strong>
        </div>
        <div>
          Vpp <strong>{vpp == null ? "—" : `${vpp.toFixed(3)} V`}</strong>
        </div>
      </div>
    </section>
  );
}
