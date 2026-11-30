import { describe, expect, it } from "vitest";
import {
  clampSmoothWindow,
  smoothMovingAverage,
  smoothSavitzkyGolay,
  smoothWaveform,
} from "./waveformSmooth";

describe("waveformSmooth", () => {
  it("clampSmoothWindow snaps to odd ladder", () => {
    expect(clampSmoothWindow(8)).toBe(7);
    expect(clampSmoothWindow(9)).toBe(9);
    expect(clampSmoothWindow(100)).toBe(11);
  });

  it("moving average reduces a spike", () => {
    const samples = [0, 0, 0, 10, 0, 0, 0];
    const out = smoothMovingAverage(samples, 5);
    expect(out[3]!).toBeLessThan(10);
    expect(out[3]!).toBeGreaterThan(0);
  });

  it("savitzky-golay keeps a slow sine closer than a hard clip", () => {
    const n = 64;
    const sine = Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * i) / n));
    const sg = smoothSavitzkyGolay(sine, 9);
    let err = 0;
    for (let i = 0; i < n; i++) err += Math.abs(sg[i]! - sine[i]!);
    expect(err / n).toBeLessThan(0.05);
  });

  it("off returns same array reference path via smoothWaveform", () => {
    const samples = [1, 2, 3];
    expect(smoothWaveform(samples, "off")).toBe(samples);
  });

  it("smoothWaveform routes modes", () => {
    const samples = [0, 1, 0, 1, 0, 1, 0];
    expect(smoothWaveform(samples, "moving_avg", 5)).not.toEqual(samples);
    expect(smoothWaveform(samples, "savitzky_golay", 7).length).toBe(samples.length);
  });
});
