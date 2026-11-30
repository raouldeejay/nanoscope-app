import { useEffect, useState } from "react";
import { getRecordStatus, startRecord, stopRecord } from "../api/client";
import { patchStore, useInstrumentStore } from "../state/instrumentStore";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function RecordPanel() {
  const recording = useInstrumentStore((s) => s.recording);
  const path = useInstrumentStore((s) => s.recordPath);
  const frames = useInstrumentStore((s) => s.recordFrames);
  const bytes = useInstrumentStore((s) => s.recordBytes);
  const connection = useInstrumentStore((s) => s.connection);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      const st = await getRecordStatus();
      patchStore({
        recording: st.recording,
        recordPath: st.path,
        recordFrames: st.frames,
        recordBytes: st.bytes,
      });
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      void refresh();
    }, 500);
    return () => window.clearInterval(id);
  }, [recording]);

  async function toggle() {
    setBusy(true);
    try {
      if (recording) {
        const st = await stopRecord();
        patchStore({
          recording: false,
          recordPath: st.path,
          recordFrames: st.frames,
          recordBytes: st.bytes,
        });
      } else {
        const st = await startRecord();
        patchStore({
          recording: true,
          recordPath: st.path,
          recordFrames: st.frames,
          recordBytes: st.bytes,
        });
      }
    } catch (e) {
      patchStore({ error: String(e) });
    } finally {
      setBusy(false);
    }
  }

  const canArm = connection === "ready" || connection === "capturing" || recording;

  return (
    <section className="panel">
      <h3>Record</h3>
      <div className="row">
        <button
          type="button"
          className={recording ? "primary record-active" : undefined}
          disabled={!canArm || busy}
          onClick={() => void toggle()}
        >
          {recording ? "Stop Record" : "Record"}
        </button>
        <button type="button" disabled={busy} onClick={() => void refresh()}>
          Status
        </button>
      </div>
      {recording ? (
        <p className="hint">
          Recording… {frames} frames
          {path ? ` → ${path}` : ""}
        </p>
      ) : path ? (
        <p className="hint">
          Saved {frames} frames ({formatBytes(bytes)})
          <br />
          <code className="path">{path}</code>
        </p>
      ) : (
        <p className="hint">Host JSONL of every published frame (orthogonal to Frame/Stream).</p>
      )}
    </section>
  );
}
