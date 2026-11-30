import { describe, expect, it } from "vitest";
import { formatAcquireWindow, shouldReapplyCapture } from "./captureReapply";

describe("shouldReapplyCapture", () => {
  it("restarts when channels change", () => {
    expect(
      shouldReapplyCapture({
        reapply: "channels",
        channelsChanged: true,
        sizeChanged: false,
        rateChanged: false,
      }),
    ).toBe(true);
  });

  it("ignores size/rate on Logic-style channels-only reapply", () => {
    expect(
      shouldReapplyCapture({
        reapply: "channels",
        channelsChanged: false,
        sizeChanged: true,
        rateChanged: true,
      }),
    ).toBe(false);
  });

  it("restarts Scope when Size changes even without live link", () => {
    expect(
      shouldReapplyCapture({
        reapply: "sizeRateChannels",
        channelsChanged: false,
        sizeChanged: true,
        rateChanged: false,
      }),
    ).toBe(true);
  });

  it("restarts Scope when Rate changes", () => {
    expect(
      shouldReapplyCapture({
        reapply: "sizeRateChannels",
        channelsChanged: false,
        sizeChanged: false,
        rateChanged: true,
      }),
    ).toBe(true);
  });
});

describe("formatAcquireWindow", () => {
  it("formats buffer duration from Size × Rate", () => {
    expect(formatAcquireWindow(1000, 1e6)).toBe("1000 sa · 1.00 ms @ 1,000,000 Hz");
  });
});
