/** Horizontal time/div helpers. With linkSizeToTimebase, s/div also drives capture Size. */

export const MIN_CAPTURE_SIZE = 16;
export const MAX_CAPTURE_SIZE = 12 * 1024; // BS10 single-buffer SRAM

/** Classic 1-2-5 ladder from 1 ns/div to 1 s/div. */
export const TIME_PER_DIV_PRESETS: number[] = (() => {
  const out: number[] = [];
  for (let exp = -9; exp <= 0; exp++) {
    for (const m of [1, 2, 5]) {
      // parseFloat keeps 1-2-5 ladder exact in decimal (avoids 2*10**-4 float noise)
      out.push(parseFloat(`${m}e${exp}`));
    }
  }
  return out;
})();

export const DEFAULT_SECONDS_PER_DIV = 1e-4; // 100 µs/div
export const HORIZONTAL_DIVS = 10;
/** Scope-style autoset: show about this many cycles across the screen. */
export const AUTO_VISIBLE_CYCLES = 4;

export function clampSecondsPerDiv(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return DEFAULT_SECONDS_PER_DIV;
  const min = TIME_PER_DIV_PRESETS[0]!;
  const max = TIME_PER_DIV_PRESETS[TIME_PER_DIV_PRESETS.length - 1]!;
  return Math.min(max, Math.max(min, v));
}

export function snapSecondsPerDiv(v: number): number {
  const clamped = clampSecondsPerDiv(v);
  let best = TIME_PER_DIV_PRESETS[0]!;
  let bestErr = Math.abs(Math.log10(clamped) - Math.log10(best));
  for (const p of TIME_PER_DIV_PRESETS) {
    const err = Math.abs(Math.log10(clamped) - Math.log10(p));
    if (err < bestErr) {
      best = p;
      bestErr = err;
    }
  }
  return best;
}

export function multiplySecondsPerDiv(v: number, factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) return clampSecondsPerDiv(v);
  return snapSecondsPerDiv(clampSecondsPerDiv(v) * factor);
}

/** Full-record time/div so the capture spans all horizontal divisions. */
export function fitSecondsPerDiv(sampleCount: number, dt: number, divsX: number = HORIZONTAL_DIVS): number {
  if (sampleCount < 2 || !(dt > 0)) return DEFAULT_SECONDS_PER_DIV;
  const span = (sampleCount - 1) * dt;
  return snapSecondsPerDiv(span / divsX);
}

export function clampCaptureSize(n: number): number {
  if (!Number.isFinite(n)) return 1024;
  return Math.min(MAX_CAPTURE_SIZE, Math.max(MIN_CAPTURE_SIZE, Math.round(n)));
}

/**
 * Capture length so the record fills the screen at `secondsPerDiv`
 * (span = s/div × horizontal divisions). Classic scope: timebase owns record length.
 */
export function sizeFromSecondsPerDiv(
  secondsPerDiv: number,
  sampleRateHz: number,
  divsX: number = HORIZONTAL_DIVS,
): number {
  const rate = Math.max(1, sampleRateHz);
  const sdiv = clampSecondsPerDiv(secondsPerDiv);
  return clampCaptureSize(sdiv * divsX * rate + 1);
}

/** Inverse of sizeFromSecondsPerDiv using Fit on the planned buffer. */
export function secondsPerDivFromSize(
  captureSize: number,
  sampleRateHz: number,
  divsX: number = HORIZONTAL_DIVS,
): number {
  const rate = Math.max(1, sampleRateHz);
  const dt = 1 / rate;
  return fitSecondsPerDiv(clampCaptureSize(captureSize), dt, divsX);
}

/**
 * Median rising zero-crossing period (relative to sample mean).
 * Classic scope autoset period estimate for repetitive signals.
 */
export function estimatePeriodSeconds(samples: number[], dt: number): number | null {
  if (samples.length < 8 || !(dt > 0)) return null;
  let sum = 0;
  for (const s of samples) sum += s;
  const mean = sum / samples.length;
  const crossings: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]! - mean;
    const b = samples[i]! - mean;
    if (a <= 0 && b > 0) {
      const frac = a === b ? 0 : -a / (b - a);
      crossings.push((i - 1 + frac) * dt);
    }
  }
  if (crossings.length < 2) return null;
  const intervals: number[] = [];
  for (let i = 1; i < crossings.length; i++) {
    const d = crossings[i]! - crossings[i - 1]!;
    if (d > 0) intervals.push(d);
  }
  if (!intervals.length) return null;
  intervals.sort((x, y) => x - y);
  const mid = Math.floor(intervals.length / 2);
  const median =
    intervals.length % 2 === 0
      ? (intervals[mid - 1]! + intervals[mid]!) / 2
      : intervals[mid]!;
  return median > 0 && Number.isFinite(median) ? median : null;
}

/**
 * Pick time/div so ~AUTO_VISIBLE_CYCLES periods fill the horizontal grid.
 * Falls back to fit-full-record when period cannot be estimated.
 */
export function autoSecondsPerDiv(
  samples: number[],
  dt: number,
  divsX: number = HORIZONTAL_DIVS,
  cycles: number = AUTO_VISIBLE_CYCLES,
): number {
  const period = estimatePeriodSeconds(samples, dt);
  if (period == null) return fitSecondsPerDiv(samples.length, dt, divsX);
  return snapSecondsPerDiv((cycles * period) / divsX);
}

export interface SampleWindow {
  start: number;
  end: number; // inclusive index
}

/** Samples covered by one screen at the given time/div. */
export function windowSampleCount(
  dt: number,
  secondsPerDiv: number,
  divsX: number = HORIZONTAL_DIVS,
): number {
  if (!(dt > 0)) return 1;
  return Math.max(1, Math.round((secondsPerDiv * divsX) / dt));
}

/** How many screen-widths of data the record holds at this time/div. */
export function screensInRecord(
  sampleCount: number,
  dt: number,
  secondsPerDiv: number,
  divsX: number = HORIZONTAL_DIVS,
): number {
  if (sampleCount < 2 || !(dt > 0)) return 1;
  const want = windowSampleCount(dt, secondsPerDiv, divsX);
  return Math.max(1, (sampleCount - 1) / want);
}

/**
 * Sample window covering `secondsPerDiv * divsX`.
 * - `startIndex` omitted → centered (static view)
 * - `startIndex` set → window begins at that index (playback / scrub)
 *
 * When the requested span is wider than the record, returns the full record
 * (caller should still map X by absolute time via `viewTimeWindow`).
 */
export function viewSampleRange(
  sampleCount: number,
  dt: number,
  secondsPerDiv: number,
  divsX: number = HORIZONTAL_DIVS,
  startIndex?: number,
): SampleWindow {
  const tw = viewTimeWindow(sampleCount, dt, secondsPerDiv, divsX, startIndex);
  return { start: tw.start, end: tw.end };
}

export interface TimeView {
  /** Seconds at the left edge of the screen. */
  tStart: number;
  /** Seconds spanned by the full screen (`s/div × divs`). */
  tSpan: number;
  /** First sample index that intersects the view (inclusive). */
  start: number;
  /** Last sample index that intersects the view (inclusive). */
  end: number;
}

/**
 * Absolute time window for drawing. Unlike stretch-to-fit, a wide s/div leaves
 * empty space around a short record so time/div always changes the scale.
 */
export function viewTimeWindow(
  sampleCount: number,
  dt: number,
  secondsPerDiv: number,
  divsX: number = HORIZONTAL_DIVS,
  startIndex?: number,
): TimeView {
  const last = Math.max(0, sampleCount - 1);
  const tSpan = Math.max(Number.EPSILON, clampSecondsPerDiv(secondsPerDiv) * divsX);
  if (sampleCount < 2 || !(dt > 0)) {
    return { tStart: 0, tSpan, start: 0, end: last };
  }

  const recordSpan = last * dt;
  let tStart: number;
  if (startIndex == null) {
    // Center the record in the view (tStart may be negative when zoomed out).
    tStart = recordSpan / 2 - tSpan / 2;
  } else {
    tStart = Math.round(startIndex) * dt;
    const maxStart = Math.max(0, recordSpan - tSpan);
    tStart = Math.max(0, Math.min(tStart, maxStart));
  }

  const start = Math.max(0, Math.min(last, Math.round(tStart / dt)));
  const want = Math.max(1, Math.round(tSpan / dt));
  const end = Math.min(last, start + want);
  return { tStart, tSpan, start, end };
}

/** Map sample index → canvas X using absolute time (not stretch-to-fit). */
export function xOfSampleTime(
  index: number,
  dt: number,
  tStart: number,
  tSpan: number,
  width: number,
): number {
  if (!(tSpan > 0) || !(dt >= 0)) return 0;
  return ((index * dt - tStart) / tSpan) * width;
}

/** Max start index so a full screen still fits in the record. */
export function maxViewStartIndex(
  sampleCount: number,
  dt: number,
  secondsPerDiv: number,
  divsX: number = HORIZONTAL_DIVS,
): number {
  if (sampleCount < 2 || !(dt > 0)) return 0;
  const last = sampleCount - 1;
  const want = windowSampleCount(dt, secondsPerDiv, divsX);
  if (want >= last) return 0;
  return last - want;
}

export function formatSecondsPerDiv(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return "—";
  const abs = Math.abs(s);
  if (abs >= 1) return `${trimNum(s)} s`;
  if (abs >= 1e-3) return `${trimNum(s * 1e3)} ms`;
  if (abs >= 1e-6) return `${trimNum(s * 1e6)} µs`;
  if (abs >= 1e-9) return `${trimNum(s * 1e9)} ns`;
  return `${s.toExponential(2)} s`;
}

function trimNum(v: number): string {
  const t = v.toPrecision(3);
  return String(Number(t));
}
