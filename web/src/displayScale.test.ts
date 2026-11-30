import { describe, expect, it } from "vitest";
import {
  DEFAULT_VOLTS_PER_DIV,
  autoDisplayScale,
  autoVoltsPerDiv,
  clampVoltsPerDiv,
  multiplyVoltsPerDiv,
  snapVoltsPerDiv,
} from "./displayScale";

describe("displayScale", () => {
  it("clamps non-positive to default", () => {
    expect(clampVoltsPerDiv(0)).toBe(DEFAULT_VOLTS_PER_DIV);
    expect(clampVoltsPerDiv(-1)).toBe(DEFAULT_VOLTS_PER_DIV);
  });

  it("multiply ×2 / ×½ snaps on ladder and clamps ends", () => {
    expect(multiplyVoltsPerDiv(1, 2)).toBe(2);
    expect(multiplyVoltsPerDiv(1, 0.5)).toBe(0.5);
    expect(multiplyVoltsPerDiv(0.05, 0.5)).toBe(0.05);
    expect(multiplyVoltsPerDiv(10, 2)).toBe(10);
  });

  it("auto picks preset so ~1 Vpp fills most of 8 divisions", () => {
    // 1 Vpp / (8 * 0.75) ≈ 0.167 → snap 0.2
    const samples = [-0.5, 0.5];
    expect(autoVoltsPerDiv(samples)).toBe(0.2);
  });

  it("auto on empty or flat returns default V/div", () => {
    expect(autoVoltsPerDiv([])).toBe(DEFAULT_VOLTS_PER_DIV);
    expect(autoVoltsPerDiv([0.1, 0.1, 0.1])).toBe(DEFAULT_VOLTS_PER_DIV);
  });

  it("snapVoltsPerDiv rounds to ladder", () => {
    expect(snapVoltsPerDiv(0.9)).toBe(1);
    expect(snapVoltsPerDiv(3)).toBe(2);
  });

  it("autoDisplayScale centers DC-shifted waveform", () => {
    // 2..4 V → mid 3 V, pp 2 → target 2/(8*0.75)=0.333 → snap 0.5
    const scale = autoDisplayScale([2, 3, 4]);
    expect(scale.voltsOffset).toBe(3);
    expect(scale.voltsPerDiv).toBe(0.5);
  });

  it("autoDisplayScale empty → offset 0", () => {
    expect(autoDisplayScale([])).toEqual({
      voltsPerDiv: DEFAULT_VOLTS_PER_DIV,
      voltsOffset: 0,
    });
  });
});
