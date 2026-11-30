import { describe, expect, it } from "vitest";
import {
  AUTO_VISIBLE_CYCLES,
  HORIZONTAL_DIVS,
  autoSecondsPerDiv,
  estimatePeriodSeconds,
  fitSecondsPerDiv,
  formatSecondsPerDiv,
  multiplySecondsPerDiv,
  secondsPerDivFromSize,
  sizeFromSecondsPerDiv,
  snapSecondsPerDiv,
  maxViewStartIndex,
  screensInRecord,
  viewSampleRange,
  viewTimeWindow,
  xOfSampleTime,
} from "./displayTimeScale";

function sine(n: number, cycles: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * cycles * i) / n));
}

describe("displayTimeScale", () => {
  it("estimates period from zero crossings", () => {
    const dt = 1e-6;
    const n = 1000;
    // 10 cycles in 1000 samples → period = 100 * dt
    const samples = sine(n, 10);
    const period = estimatePeriodSeconds(samples, dt);
    expect(period).not.toBeNull();
    expect(period!).toBeCloseTo(100 * dt, 6);
  });

  it("autoSecondsPerDiv aims for ~4 cycles on screen", () => {
    const dt = 1e-6;
    const samples = sine(2000, 20);
    const period = 100 * dt; // 20 cycles / 2000 samples
    const sdiv = autoSecondsPerDiv(samples, dt);
    const span = sdiv * HORIZONTAL_DIVS;
    const cyclesOnScreen = span / period;
    expect(cyclesOnScreen).toBeGreaterThan(AUTO_VISIBLE_CYCLES * 0.5);
    expect(cyclesOnScreen).toBeLessThan(AUTO_VISIBLE_CYCLES * 2.5);
  });

  it("auto falls back to fit when flat", () => {
    const dt = 1e-6;
    const samples = Array(500).fill(0.5);
    expect(autoSecondsPerDiv(samples, dt)).toBe(fitSecondsPerDiv(500, dt));
  });

  it("multiply clamps on ladder", () => {
    expect(multiplySecondsPerDiv(1e-4, 2)).toBe(2e-4);
    expect(multiplySecondsPerDiv(1e-9, 0.5)).toBe(1e-9);
  });

  it("viewSampleRange centers a short window", () => {
    const w = viewSampleRange(1001, 1e-6, 50e-6); // 0.5 ms window → 500 samples
    expect(w.end - w.start).toBe(500);
    expect(w.start).toBeGreaterThan(0);
    expect(w.end).toBeLessThan(1000);
  });

  it("viewSampleRange respects startIndex for playback", () => {
    const w = viewSampleRange(1001, 1e-6, 50e-6, 10, 100);
    expect(w.start).toBe(100);
    expect(w.end - w.start).toBe(500);
  });

  it("viewTimeWindow keeps absolute scale when zoomed out past the record", () => {
    // 512 samples @ 1 µs ≈ 511 µs record; 100 µs/div → 1 ms screen
    const tw = viewTimeWindow(512, 1e-6, 1e-4);
    expect(tw.tSpan).toBeCloseTo(1e-3, 12);
    expect(tw.tStart).toBeLessThan(0); // record centered with empty sides
    const x0 = xOfSampleTime(0, 1e-6, tw.tStart, tw.tSpan, 1000);
    const xLast = xOfSampleTime(511, 1e-6, tw.tStart, tw.tSpan, 1000);
    expect(xLast - x0).toBeCloseTo(511, 0); // ~half the screen, not full width
  });

  it("viewTimeWindow zoom-in matches sample window width", () => {
    const tw = viewTimeWindow(1001, 1e-6, 50e-6);
    expect(tw.tSpan).toBeCloseTo(5e-4, 12);
    expect(tw.end - tw.start).toBe(500);
  });

  it("screensInRecord counts screen-widths in the buffer", () => {
    // 2000 samples @ 1 µs, 100 µs/div → window 1000 samples → ~2 screens
    expect(screensInRecord(2001, 1e-6, 1e-4)).toBeCloseTo(2, 5);
  });

  it("maxViewStartIndex leaves one screen at the end", () => {
    expect(maxViewStartIndex(1001, 1e-6, 50e-6)).toBe(500);
  });

  it("formatSecondsPerDiv uses units", () => {
    expect(formatSecondsPerDiv(1e-3)).toContain("ms");
    expect(formatSecondsPerDiv(1e-6)).toContain("µs");
  });

  it("snapSecondsPerDiv", () => {
    expect(snapSecondsPerDiv(3e-4)).toBe(2e-4);
  });

  it("sizeFromSecondsPerDiv matches screen span at rate", () => {
    // 100 µs/div × 10 div × 1 MS/s = 1000 samples (+1)
    expect(sizeFromSecondsPerDiv(1e-4, 1_000_000)).toBe(1001);
  });

  it("secondsPerDivFromSize round-trips near sizeFromSecondsPerDiv", () => {
    const rate = 1_000_000;
    const size = sizeFromSecondsPerDiv(1e-4, rate);
    const sdiv = secondsPerDivFromSize(size, rate);
    expect(sizeFromSecondsPerDiv(sdiv, rate)).toBe(size);
  });
});