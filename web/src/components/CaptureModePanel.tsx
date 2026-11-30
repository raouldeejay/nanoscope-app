import { patchStore, useInstrumentStore, type CaptureMode } from "../state/instrumentStore";

const MODES: { id: CaptureMode; label: string }[] = [
  { id: "frame", label: "Frame" },
  { id: "stream", label: "Stream" },
];

export function CaptureModePanel() {
  const mode = useInstrumentStore((s) => s.captureMode);
  const capturing = useInstrumentStore((s) => s.connection === "capturing");

  return (
    <section className="panel">
      <h3>Capture</h3>
      <div className="row mode-toggle">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={mode === m.id ? "primary" : undefined}
            disabled={capturing && mode !== m.id}
            onClick={() => patchStore({ captureMode: m.id })}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="hint">
        {mode === "stream"
          ? "Live refresh: small chunks for higher FPS (Size capped). Gaps between dumps remain until VM stream."
          : "Full buffer: keeps your Size/Rate for fidelity; still updates by repeating dumps (not single-shot yet)."}
      </p>
    </section>
  );
}
