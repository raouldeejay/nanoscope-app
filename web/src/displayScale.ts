/** Display-only V/div helpers (not hardware converter range). */

export const VDIV_PRESETS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10] as const;

export const DEFAULT_VOLTS_PER_DIV = 1;

export interface AutoDisplayScale {
  voltsPerDiv: number;
  /** Voltage placed at vertical mid-line (display center). */
  voltsOffset: number;
}

export function clampVoltsPerDiv(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return DEFAULT_VOLTS_PER_DIV;
  const min = VDIV_PRESETS[0]!;
  const max = VDIV_PRESETS[VDIV_PRESETS.length - 1]!;
  return Math.min(max, Math.max(min, v));
}

/** Snap to nearest preset on the ladder. */
export function snapVoltsPerDiv(v: number): number {
  const clamped = clampVoltsPerDiv(v);
  let best: number = VDIV_PRESETS[0]!;
  let bestErr = Math.abs(Math.log10(clamped) - Math.log10(best));
  for (const p of VDIV_PRESETS) {
    const err = Math.abs(Math.log10(clamped) - Math.log10(p));
    if (err < bestErr) {
      best = p;
      bestErr = err;
    }
  }
  return best;
}

export function multiplyVoltsPerDiv(v: number, factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) return clampVoltsPerDiv(v);
  return snapVoltsPerDiv(clampVoltsPerDiv(v) * factor);
}

function sampleExtents(samples: number[]): { min: number; max: number } | null {
  if (!samples.length) return null;
  let min = samples[0]!;
  let max = samples[0]!;
  for (const s of samples) {
    if (s < min) min = s;
    if (s > max) max = s;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min, max };
}

/**
 * Choose V/div so peak-to-peak fills ~`fill` of the vertical span (`divsY` divisions).
 * @deprecated Prefer autoDisplayScale — kept for callers that only need V/div.
 */
export function autoVoltsPerDiv(
  samples: number[],
  divsY: number = 8,
  fill: number = 0.75,
): number {
  return autoDisplayScale(samples, divsY, fill).voltsPerDiv;
}

/** Fit V/div and center the waveform mid-point on the vertical mid-line. */
export function autoDisplayScale(
  samples: number[],
  divsY: number = 8,
  fill: number = 0.75,
): AutoDisplayScale {
  const ext = sampleExtents(samples);
  if (!ext) return { voltsPerDiv: DEFAULT_VOLTS_PER_DIV, voltsOffset: 0 };
  const pp = ext.max - ext.min;
  const voltsOffset = (ext.min + ext.max) / 2;
  if (!(pp > 0)) {
    return { voltsPerDiv: DEFAULT_VOLTS_PER_DIV, voltsOffset };
  }
  const target = pp / (divsY * fill);
  return { voltsPerDiv: snapVoltsPerDiv(target), voltsOffset };
}
