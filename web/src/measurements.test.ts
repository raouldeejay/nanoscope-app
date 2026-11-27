import { describe, expect, it } from "vitest";
import { deltaTime, deltaVoltage, frequencyFromDelta, peakToPeak } from "./measurements";

describe("measurements", () => {
  it("computes Δt and 1/Δt from cursor fractions", () => {
    const dt = deltaTime({ t1: 0.1, t2: 0.6, v1: 0, v2: 0 }, 1001, 1e-6);
    // 0.5 * 1000 * 1e-6 = 5e-4
    expect(dt).toBeCloseTo(5e-4, 12);
    expect(frequencyFromDelta(dt)).toBeCloseTo(2000, 6);
  });

  it("scales ΔV by probe attenuation", () => {
    expect(deltaVoltage({ t1: 0, t2: 1, v1: -0.5, v2: 0.5 }, 10)).toBeCloseTo(10, 12);
  });

  it("computes Vpp with attenuation", () => {
    expect(peakToPeak([-1, 0, 2], 1)).toBe(3);
    expect(peakToPeak([-1, 0, 2], 10)).toBe(30);
  });
});
