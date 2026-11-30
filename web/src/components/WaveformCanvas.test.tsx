import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WaveformCanvas } from "./WaveformCanvas";
import type { Frame } from "../api/types";

const stubFrame: Frame = {
  t0: 0,
  dt: 1e-6,
  channels: [
    {
      id: "A",
      kind: "analog",
      samples: Array.from({ length: 256 }, (_, i) => Math.sin(i / 10)),
    },
  ],
};

describe("WaveformCanvas", () => {
  it("renders without throwing given a stub frame", () => {
    expect(() =>
      render(
        <WaveformCanvas
          frame={stubFrame}
          voltsPerDiv={1}
          secondsPerDiv={1e-4}
          cursors={{ t1: 0.2, t2: 0.7, v1: -1, v2: 1 }}
        />,
      ),
    ).not.toThrow();
  });
});
