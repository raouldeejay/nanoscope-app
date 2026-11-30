import { useEffect, useRef } from "react";
import type { Frame } from "../api/types";
import { multiplyVoltsPerDiv } from "../displayScale";
import { CANVAS_BG, setupHiDpiCanvas } from "../canvasSetup";
import { multiplySecondsPerDiv, viewTimeWindow, xOfSampleTime } from "../displayTimeScale";
import type { CursorState } from "../measurements";
import { getStore, patchStore } from "../state/instrumentStore";
import { smoothWaveform, type WaveformSmoothMode } from "../waveformSmooth";

const CHANNEL_COLORS: Record<string, string> = {
  A: "#e8c547",
  B: "#5ad67d",
};

const HIT_PX = 8;

interface Props {
  frame: Frame | null;
  voltsPerDiv: number;
  /** Voltage drawn at the vertical mid-line. */
  voltsOffset?: number;
  secondsPerDiv: number;
  /** When set, window starts here instead of centered. */
  viewStartIndex?: number | null;
  waveformSmooth?: WaveformSmoothMode;
  waveformSmoothWindow?: number;
  cursors: CursorState;
}

type DragKind = "t1" | "t2" | "v1" | "v2" | null;

export function WaveformCanvas({
  frame,
  voltsPerDiv,
  voltsOffset = 0,
  secondsPerDiv,
  viewStartIndex = null,
  waveformSmooth = "off",
  waveformSmoothWindow = 9,
  cursors,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragKind>(null);
  const layoutRef = useRef({
    w: 1,
    h: 1,
    mid: 0.5,
    pxPerVolt: 1,
    voltsOffset: 0,
    tStart: 0,
    tSpan: 1,
    dt: 1e-6,
    last: 1,
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const setup = setupHiDpiCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    const divsX = 10;
    const divsY = 8;
    const mid = h / 2;
    const pxPerVolt = h / (divsY * voltsPerDiv);

    const analog = frame?.channels.find((c) => c.kind === "analog" && c.samples.length);
    const n = analog?.samples.length ?? 2;
    const dt = frame?.dt ?? 1e-6;
    const win = viewTimeWindow(
      n,
      dt,
      secondsPerDiv,
      divsX,
      viewStartIndex == null ? undefined : viewStartIndex,
    );
    const last = Math.max(1, n - 1);

    layoutRef.current = {
      w,
      h,
      mid,
      pxPerVolt,
      voltsOffset,
      tStart: win.tStart,
      tSpan: win.tSpan,
      dt,
      last,
    };

    const yOf = (volts: number) => mid - (volts - voltsOffset) * pxPerVolt;
    const xOfIndex = (i: number) => xOfSampleTime(i, dt, win.tStart, win.tSpan, w);
    const xOfFrac = (frac: number) => xOfIndex(frac * last);

    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(120, 160, 140, 0.18)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= divsX; i++) {
      const x = (i / divsX) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let i = 0; i <= divsY; i++) {
      const y = (i / divsY) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(120, 160, 140, 0.45)";
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w, mid);
    ctx.stroke();

    if (frame) {
      for (const ch of frame.channels) {
        if (ch.kind !== "analog" || ch.samples.length === 0) continue;
        const drawn = smoothWaveform(ch.samples, waveformSmooth, waveformSmoothWindow);
        ctx.strokeStyle = CHANNEL_COLORS[ch.id] ?? "#9fd4ff";
        ctx.lineWidth = 1.5;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        let started = false;
        let prevX = 0;
        let prevY = 0;
        for (let i = win.start; i <= win.end && i < drawn.length; i++) {
          const x = xOfIndex(i);
          const y = yOf(drawn[i]!);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else if (waveformSmooth !== "off") {
            // Midpoint quadratic segments soften polyline corners after filtering.
            const mx = (prevX + x) / 2;
            const my = (prevY + y) / 2;
            ctx.quadraticCurveTo(prevX, prevY, mx, my);
          } else {
            ctx.lineTo(x, y);
          }
          prevX = x;
          prevY = y;
        }
        if (started && waveformSmooth !== "off") ctx.lineTo(prevX, prevY);
        ctx.stroke();
      }
    }

    const drawVLine = (frac: number, label: string) => {
      const x = xOfFrac(frac);
      if (x < -2 || x > w + 2) return;
      ctx.strokeStyle = "rgba(157, 212, 255, 0.85)";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(157, 212, 255, 0.9)";
      ctx.font = "11px IBM Plex Mono, monospace";
      ctx.fillText(label, Math.min(w - 20, Math.max(0, x + 4)), 14);
    };
    drawVLine(cursors.t1, "T1");
    drawVLine(cursors.t2, "T2");

    const drawHLine = (volts: number, label: string) => {
      const y = yOf(volts);
      ctx.strokeStyle = "rgba(232, 197, 71, 0.75)";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(232, 197, 71, 0.9)";
      ctx.font = "11px IBM Plex Mono, monospace";
      ctx.fillText(label, 6, Math.max(12, Math.min(h - 4, y - 4)));
    };
    drawHLine(cursors.v1, "V1");
    drawHLine(cursors.v2, "V2");
  }, [
    frame,
    voltsPerDiv,
    voltsOffset,
    secondsPerDiv,
    viewStartIndex,
    waveformSmooth,
    waveformSmoothWindow,
    cursors,
  ]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    function hitTest(clientX: number, clientY: number): DragKind {
      const rect = canvas!.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { w, mid, pxPerVolt, voltsOffset: off, tStart, tSpan, dt, last } = layoutRef.current;
      const xOfFrac = (frac: number) => xOfSampleTime(frac * last, dt, tStart, tSpan, w);
      const tx1 = xOfFrac(cursors.t1);
      const tx2 = xOfFrac(cursors.t2);
      const vy1 = mid - (cursors.v1 - off) * pxPerVolt;
      const vy2 = mid - (cursors.v2 - off) * pxPerVolt;
      const candidates: { kind: DragKind; d: number }[] = [
        { kind: "t1", d: Math.abs(x - tx1) },
        { kind: "t2", d: Math.abs(x - tx2) },
        { kind: "v1", d: Math.abs(y - vy1) },
        { kind: "v2", d: Math.abs(y - vy2) },
      ];
      candidates.sort((a, b) => a.d - b.d);
      const best = candidates[0]!;
      if (best.d > HIT_PX) return null;
      return best.kind;
    }

    function onWheel(ev: WheelEvent) {
      ev.preventDefault();
      const factor = ev.deltaY > 0 ? 2 : 0.5;
      if (ev.shiftKey) {
        patchStore({
          secondsPerDiv: multiplySecondsPerDiv(getStore().secondsPerDiv, factor),
        });
      } else {
        patchStore({ voltsPerDiv: multiplyVoltsPerDiv(getStore().voltsPerDiv, factor) });
      }
    }

    function onPointerDown(ev: PointerEvent) {
      const kind = hitTest(ev.clientX, ev.clientY);
      if (!kind) return;
      dragRef.current = kind;
      canvas!.setPointerCapture(ev.pointerId);
    }

    function onPointerMove(ev: PointerEvent) {
      const kind = dragRef.current;
      if (!kind) return;
      const rect = canvas!.getBoundingClientRect();
      const { w, mid, pxPerVolt, voltsOffset: off, tStart, tSpan, dt, last } = layoutRef.current;
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const cursorsNow = getStore().cursors;
      if (kind === "t1" || kind === "t2") {
        const t = tStart + (x / Math.max(1, w)) * tSpan;
        const idx = t / Math.max(Number.EPSILON, dt);
        const frac = Math.min(1, Math.max(0, idx / Math.max(1, last)));
        patchStore({ cursors: { ...cursorsNow, [kind]: frac } });
      } else {
        const volts = off + (mid - y) / Math.max(1e-9, pxPerVolt);
        patchStore({ cursors: { ...cursorsNow, [kind]: volts } });
      }
    }

    function onPointerUp() {
      dragRef.current = null;
    }

    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
    };
  }, [cursors.t1, cursors.t2, cursors.v1, cursors.v2]);

  return <canvas ref={ref} className="wave-canvas" aria-label="Waveform display" />;
}
