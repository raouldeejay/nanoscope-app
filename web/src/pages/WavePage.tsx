import { GeneratorPanel } from "../components/GeneratorPanel";
import { WaveformCanvas } from "../components/WaveformCanvas";
import { useInstrumentStore } from "../state/instrumentStore";

export function WavePage() {
  const frame = useInstrumentStore((s) => s.frame);
  const voltsPerDiv = useInstrumentStore((s) => s.voltsPerDiv);
  const gen = useInstrumentStore((s) => s.generator);

  // Preview: synthetic sine when no live frame (generator-only view).
  const preview =
    frame ??
    (gen.enabled
      ? {
          t0: 0,
          dt: 1 / 50_000,
          channels: [
            {
              id: "A",
              kind: "analog" as const,
              samples: Array.from({ length: 400 }, (_, i) => {
                const t = i / 50_000;
                return gen.offset_v + gen.amplitude_v * Math.sin(2 * Math.PI * gen.frequency_hz * t);
              }),
            },
          ],
        }
      : null);

  return (
    <div className="scope-layout">
      <div className="display">
        <WaveformCanvas frame={preview} voltsPerDiv={voltsPerDiv} />
        <p className="muted">
          Preview of programmed waveform. On hardware, loop WavePort to CH-A and use Scope to
          verify (protocol generator mapping still pending).
        </p>
      </div>
      <aside className="side">
        <GeneratorPanel />
      </aside>
    </div>
  );
}
