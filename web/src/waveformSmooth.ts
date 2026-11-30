/** Display-only waveform smoothing (does not alter stored samples / measurements). */

export type WaveformSmoothMode = "off" | "moving_avg" | "savitzky_golay";

export const WAVEFORM_SMOOTH_MODES: { id: WaveformSmoothMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "moving_avg", label: "Moving avg" },
  { id: "savitzky_golay", label: "Savitzky–Golay" },
];

/** Odd windows with known quadratic Savitzky–Golay coefficients. */
export const SMOOTH_WINDOWS = [5, 7, 9, 11] as const;

export function clampSmoothWindow(w: number): number {
  const target = Math.round(w);
  let best: number = SMOOTH_WINDOWS[0]!;
  let bestErr = Math.abs(target - best);
  for (const c of SMOOTH_WINDOWS) {
    const err = Math.abs(target - c);
    if (err < bestErr) {
      best = c;
      bestErr = err;
    }
  }
  return best;
}

/**
 * Quadratic Savitzky–Golay coefficients for odd window size
 * (standard lab filter: smooths noise, preserves peaks better than a boxcar).
 */
function savitzkyGolayQuadraticCoeffs(window: number): number[] {
  switch (window) {
    case 5:
      return [-3, 12, 17, 12, -3].map((c) => c / 35);
    case 7:
      return [-2, 3, 6, 7, 6, 3, -2].map((c) => c / 21);
    case 9:
      return [-21, 14, 39, 54, 59, 54, 39, 14, -21].map((c) => c / 231);
    case 11:
      return [-36, 9, 44, 69, 84, 89, 84, 69, 44, 9, -36].map((c) => c / 429);
    default:
      return Array.from({ length: window }, () => 1 / window);
  }
}

function convolveCentered(samples: number[], coeffs: number[]): number[] {
  const n = samples.length;
  const half = (coeffs.length - 1) / 2;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = 0; k < coeffs.length; k++) {
      const j = i + k - half;
      const jj = j < 0 ? 0 : j >= n ? n - 1 : j;
      acc += coeffs[k]! * samples[jj]!;
    }
    out[i] = acc;
  }
  return out;
}

export function smoothMovingAverage(samples: number[], window: number): number[] {
  const w = clampSmoothWindow(window);
  const coeffs = Array.from({ length: w }, () => 1 / w);
  return convolveCentered(samples, coeffs);
}

export function smoothSavitzkyGolay(samples: number[], window: number): number[] {
  const w = clampSmoothWindow(window);
  return convolveCentered(samples, savitzkyGolayQuadraticCoeffs(w));
}

export function smoothWaveform(
  samples: number[],
  mode: WaveformSmoothMode,
  window: number = 9,
): number[] {
  if (mode === "off" || samples.length < 3) return samples;
  if (mode === "moving_avg") return smoothMovingAverage(samples, window);
  return smoothSavitzkyGolay(samples, window);
}
