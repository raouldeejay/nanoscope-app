import { useEffect, useRef } from "react";
import {
  maxViewStartIndex,
  screensInRecord,
} from "../displayTimeScale";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

/**
 * Timed scrub through a long capture: wall-clock × speed advances the view
 * by the same duration in sample time (dt), so one screen of data plays in
 * (screen_span / speed) real seconds.
 */
export function TracePlayback() {
  const frame = useInstrumentStore((s) => s.frame);
  const sdiv = useInstrumentStore((s) => s.secondsPerDiv);
  const viewStart = useInstrumentStore((s) => s.viewStartIndex);
  const playing = useInstrumentStore((s) => s.tracePlay);
  const speed = useInstrumentStore((s) => s.tracePlaySpeed);
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number | null>(null);
  const headRef = useRef(0);

  const analog = frame?.channels.find((c) => c.kind === "analog" && c.samples.length);
  const n = analog?.samples.length ?? 0;
  const dt = frame?.dt ?? 0;
  const screens = n > 1 && dt > 0 ? screensInRecord(n, dt, sdiv) : 1;
  const maxStart = n > 1 && dt > 0 ? maxViewStartIndex(n, dt, sdiv) : 0;
  const multiScreen = screens > 1.05;

  useEffect(() => {
    if (viewStart != null) headRef.current = viewStart;
  }, [viewStart]);

  // Reset playhead when a new frame arrives (new t0).
  const frameT0 = frame?.t0;
  useEffect(() => {
    if (frameT0 == null) return;
    headRef.current = 0;
    if (getStore().tracePlay) {
      patchStore({ viewStartIndex: 0 });
    }
  }, [frameT0]);

  useEffect(() => {
    if (!playing || !multiScreen || !(dt > 0)) {
      lastTsRef.current = null;
      return;
    }
    if (getStore().viewStartIndex == null) {
      patchStore({ viewStartIndex: headRef.current });
    }

    const tick = (ts: number) => {
      const last = lastTsRef.current;
      lastTsRef.current = ts;
      if (last != null) {
        const wallDt = (ts - last) / 1000;
        const spd = Math.max(0.05, getStore().tracePlaySpeed);
        // Advance by acquisition-time equivalent: Δsamples = (wall × speed) / dt
        const advance = (wallDt * spd) / dt;
        let next = headRef.current + advance;
        const max = maxViewStartIndex(
          getStore().frame?.channels.find((c) => c.kind === "analog")?.samples.length ?? 0,
          getStore().frame?.dt ?? dt,
          getStore().secondsPerDiv,
        );
        if (next >= max) {
          next = 0; // loop
        }
        headRef.current = next;
        patchStore({ viewStartIndex: next });
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [playing, multiScreen, dt, sdiv, n]);

  if (!frame || n < 2) {
    return (
      <section className="panel">
        <h3>Playback</h3>
        <p className="muted">Capture a frame to scrub / animate.</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h3>Playback</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: "0.75rem" }}>
        {multiScreen
          ? `~${screens.toFixed(1)} screens in buffer @ current s/div`
          : "Buffer fits one screen — grow Size or tighten s/div for multi-frame play"}
      </p>
      <div className="row vdiv-actions">
        <button
          type="button"
          className={playing ? "primary" : undefined}
          disabled={!multiScreen}
          onClick={() => {
            const on = !getStore().tracePlay;
            patchStore({
              tracePlay: on,
              viewStartIndex: on ? headRef.current : getStore().viewStartIndex,
            });
          }}
          title="Advance the view window using sample dt as the time base"
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={() => {
            headRef.current = 0;
            patchStore({ viewStartIndex: 0, tracePlay: false });
          }}
        >
          Reset
        </button>
        <button
          type="button"
          onClick={() => patchStore({ viewStartIndex: null, tracePlay: false })}
          title="Centered static view"
        >
          Center
        </button>
      </div>
      <label className="row">
        Speed
        <select
          value={speed}
          onChange={(e) => patchStore({ tracePlaySpeed: Number(e.target.value) })}
        >
          <option value={0.25}>0.25×</option>
          <option value={0.5}>0.5×</option>
          <option value={1}>1× (realtime)</option>
          <option value={2}>2×</option>
          <option value={4}>4×</option>
          <option value={8}>8×</option>
        </select>
      </label>
      <label className="row slider-field">
        <span>Scrub</span>
        <input
          type="range"
          min={0}
          max={Math.max(1, maxStart)}
          step={1}
          disabled={maxStart <= 0}
          value={Math.min(maxStart, Math.round(viewStart ?? headRef.current))}
          onChange={(e) => {
            const v = Number(e.target.value);
            headRef.current = v;
            patchStore({ viewStartIndex: v, tracePlay: false });
          }}
        />
      </label>
    </section>
  );
}
