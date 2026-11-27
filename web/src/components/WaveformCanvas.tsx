import { useEffect, useRef } from "react";
import type { Frame } from "../api/types";

const CHANNEL_COLORS: Record<string, string> = {
  A: "#e8c547",
  B: "#5ad67d",
};

interface Props {
  frame: Frame | null;
  voltsPerDiv: number;
}

export function WaveformCanvas({ frame, voltsPerDiv }: Props) {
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

    ctx.strokeStyle = "rgba(120, 160, 140, 0.18)";
    ctx.lineWidth = 1;
    const divsX = 10;
    const divsY = 8;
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

    if (!frame) return;
    const mid = h / 2;
    const pxPerVolt = h / (divsY * voltsPerDiv);

    for (const ch of frame.channels) {
      if (ch.kind !== "analog" || ch.samples.length === 0) continue;
      ctx.strokeStyle = CHANNEL_COLORS[ch.id] ?? "#9fd4ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = ch.samples.length;
      for (let i = 0; i < n; i++) {
        const x = (i / Math.max(1, n - 1)) * w;
        const y = mid - ch.samples[i]! * pxPerVolt;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [frame, voltsPerDiv]);

  return <canvas ref={ref} className="wave-canvas" aria-label="Waveform display" />;
}
