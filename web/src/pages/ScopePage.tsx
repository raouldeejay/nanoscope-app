import { useEffect, useRef } from "react";
import {
  connectFrames,
  getCaptureStatus,
  startCapture,
  stopCapture,
} from "../api/client";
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
  const intentionalCloseRef = useRef(false);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      wsRef.current?.close();
    };
  }, []);

  function attachFrames() {
    const prev = wsRef.current;
    const ws = connectFrames(
      (f) => patchStore({ frame: f }),
      async () => {
        if (intentionalCloseRef.current) return;
        if (wsRef.current !== ws) return;
        try {
          const status = await getCaptureStatus();
          if (status.state === "error") {
            patchStore({
              connection: "error",
              error: status.error ?? "capture failed",
            });
          } else if (status.state === "idle") {
            patchStore({ connection: "ready" });
          }
        } catch {
          patchStore({ connection: "error", error: "capture stream closed" });
        }
      },
    );
    wsRef.current = ws;
    // Close previous after the new socket exists so the agent grace window
    // sees a subscriber and does not stop capture on re-Run.
    prev?.close();
  }

  async function run() {
    const { capture } = getStore();
    try {
      intentionalCloseRef.current = false;
      const result = await startCapture(capture);
      patchStore({
        connection: "capturing",
        warnings: result.warnings,
        capture: result.applied,
        error: null,
      });
      attachFrames();
    } catch (e) {
      patchStore({ connection: "error", error: String(e) });
    }
  }

  async function stop() {
    intentionalCloseRef.current = true;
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
