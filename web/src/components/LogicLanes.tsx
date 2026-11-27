import { useEffect, useRef } from "react";
import type { Frame } from "../api/types";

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
}

export function LogicLanes({ frame }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#0b1210";
    ctx.fillRect(0, 0, w, h);

    const logic = frame?.channels.filter((c) => c.kind === "logic") ?? [];
    if (logic.length === 0) {
      ctx.fillStyle = "#7f9a8c";
      ctx.font = "12px IBM Plex Mono, monospace";
      ctx.fillText("No logic channels enabled", 12, 24);
      return;
    }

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
      let prev = samples[0] ? 1 : 0;
      ctx.moveTo(40, prev ? y1 : y0);
      for (let i = 0; i < samples.length; i++) {
        const x = 40 + (i / Math.max(1, samples.length - 1)) * (w - 48);
        const level = samples[i] ? 1 : 0;
        const y = level ? y1 : y0;
        if (level !== prev) {
          ctx.lineTo(x, prev ? y1 : y0);
          ctx.lineTo(x, y);
          prev = level;
        } else if (i === samples.length - 1) {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    });
  }, [frame]);

  return <canvas ref={ref} className="logic-canvas" aria-label="Logic lanes" />;
}
