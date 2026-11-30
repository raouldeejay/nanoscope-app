import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RecordPanel } from "./RecordPanel";
import { patchStore, resetStoreForTests } from "../state/instrumentStore";

describe("RecordPanel", () => {
  it("keeps saved byte count across remount (Scope ↔ Logic)", () => {
    resetStoreForTests();
    patchStore({
      connection: "ready",
      recording: false,
      recordPath: "/tmp/cap.jsonl",
      recordFrames: 43,
      recordBytes: 249149,
    });
    const { unmount } = render(<RecordPanel />);
    expect(screen.getByText(/Saved 43 frames \(243\.3 KB\)/)).toBeTruthy();
    unmount();
    render(<RecordPanel />);
    expect(screen.getByText(/Saved 43 frames \(243\.3 KB\)/)).toBeTruthy();
  });
});
