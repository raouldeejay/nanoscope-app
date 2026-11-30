import { useEffect, useRef } from "react";
import type { Frame } from "../api/types";
import { CANVAS_BG, setupHiDpiCanvas } from "../canvasSetup";
import { viewTimeWindow, xOfSampleTime } from "../displayTimeScale";

const COLORS = [
  "#ffffff",
  "#c0392b",
  "#e67e22",
  "#f1c40f",
  "#2ecc71",
  "#1abc9c",
  "#3498db",
  "#9b59b6",
];

interface Props {
  frame: Frame | null;
  secondsPerDiv: number;
  viewStartIndex?: number | null;
}

export function LogicLanes({ frame, secondsPerDiv, viewStartIndex = null }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const setup = setupHiDpiCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, w, h);

    const logic = frame?.channels.filter((c) => c.kind === "logic") ?? [];
    if (logic.length === 0) {
      ctx.fillStyle = "#7f9a8c";
      ctx.font = "12px IBM Plex Mono, monospace";
      ctx.fillText("No logic channels enabled", 12, 24);
      return;
    }

    const n = logic[0]?.samples.length ?? 2;
    const dt = frame?.dt ?? 1e-6;
    const win = viewTimeWindow(
      n,
      dt,
      secondsPerDiv,
      10,
      viewStartIndex == null ? undefined : viewStartIndex,
    );
    const x0 = 40;
    const plotW = w - 48;

    const laneH = h / logic.length;
    logic.forEach((ch, idx) => {
      const color = COLORS[idx % COLORS.length]!;
      const y1 = idx * laneH + laneH * 0.7;
      const y0 = idx * laneH + laneH * 0.25;
      ctx.fillStyle = color;
      ctx.font = "11px IBM Plex Mono, monospace";
      ctx.fillText(ch.id, 6, idx * laneH + 14);

      const samples = ch.samples;
      if (samples.length === 0) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const iStart = Math.max(win.start, 0);
      const iEnd = Math.min(win.end, samples.length - 1);
      let prev = samples[iStart] ? 1 : 0;
      const xAt = (i: number) => x0 + xOfSampleTime(i, dt, win.tStart, win.tSpan, plotW);
      ctx.moveTo(xAt(iStart), prev ? y1 : y0);
      for (let i = iStart; i <= iEnd; i++) {
        const x = xAt(i);
        const level = samples[i] ? 1 : 0;
        const y = level ? y1 : y0;
        if (level !== prev) {
          ctx.lineTo(x, prev ? y1 : y0);
          ctx.lineTo(x, y);
          prev = level;
        } else if (i === iEnd) {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    });
  }, [frame, secondsPerDiv, viewStartIndex]);

  return <canvas ref={ref} className="logic-canvas" aria-label="Logic lanes" />;
}
