import { useEffect, useRef } from "react";
import { connectFrames, startCapture, stopCapture } from "../api/client";
import { ChannelPanel } from "../components/ChannelPanel";
import { CursorReadouts } from "../components/CursorReadouts";
import { GeneratorPanel } from "../components/GeneratorPanel";
import { LogicLanes } from "../components/LogicLanes";
import { TimebasePanel } from "../components/TimebasePanel";
import { TriggerPanel } from "../components/TriggerPanel";
import { WaveformCanvas } from "../components/WaveformCanvas";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

export function ScopePage() {
  const frame = useInstrumentStore((s) => s.frame);
  const voltsPerDiv = useInstrumentStore((s) => s.voltsPerDiv);
  const connection = useInstrumentStore((s) => s.connection);
  const warnings = useInstrumentStore((s) => s.warnings);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  async function run() {
    const { capture } = getStore();
    try {
      const result = await startCapture(capture);
      patchStore({
        connection: "capturing",
        warnings: result.warnings,
        capture: result.applied,
        error: null,
      });
      wsRef.current?.close();
      wsRef.current = connectFrames((f) => patchStore({ frame: f }));
    } catch (e) {
      patchStore({ connection: "error", error: String(e) });
    }
  }

  async function stop() {
    try {
      await stopCapture();
    } catch {
      /* ignore */
    }
    wsRef.current?.close();
    wsRef.current = null;
    patchStore({ connection: "ready" });
  }

  const canRun = connection === "ready" || connection === "capturing";

  return (
    <div className="scope-layout">
      <div className="display">
        <WaveformCanvas frame={frame} voltsPerDiv={voltsPerDiv} />
        <LogicLanes frame={frame} />
        <div className="run-bar">
          <button type="button" className="primary" onClick={run} disabled={!canRun}>
            Run
          </button>
          <button type="button" onClick={stop} disabled={connection !== "capturing"}>
            Stop
          </button>
          {warnings.length ? <span className="warn">{warnings.join("; ")}</span> : null}
        </div>
      </div>
      <aside className="side">
        <ChannelPanel />
        <TimebasePanel />
        <TriggerPanel />
        <CursorReadouts frame={frame} />
        <GeneratorPanel compact />
      </aside>
    </div>
  );
}
