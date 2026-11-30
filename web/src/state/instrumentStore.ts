import { useSyncExternalStore } from "react";
import type { CaptureConfig, Frame, GeneratorConfig } from "../api/types";
import type { CursorState } from "../measurements";
import type { WaveformSmoothMode } from "../waveformSmooth";

export type Instrument = "scope" | "logic" | "wave";
export type ConnState = "disconnected" | "connecting" | "ready" | "capturing" | "error";
export type CaptureMode = "frame" | "stream";

interface Store {
  instrument: Instrument;
  connection: ConnState;
  deviceName: string | null;
  error: string | null;
  frame: Frame | null;
  /** Soft stream vs classic frame Run. */
  captureMode: CaptureMode;
  recording: boolean;
  recordPath: string | null;
  recordFrames: number;
  /** Last known recording size (survives Scope ↔ Logic remounts). */
  recordBytes: number;
  capture: CaptureConfig;
  voltsPerDiv: number;
  /** Display vertical center: this voltage sits on the mid grid line. */
  voltsOffset: number;
  /** Display horizontal scale (seconds per division); zooms into the frame. */
  secondsPerDiv: number;
  /** When true, s/div drives capture Size (and Size/Rate updates s/div). */
  linkSizeToTimebase: boolean;
  /**
   * Start sample of the visible window. `null` = centered static view.
   * Set during scrub / timed playback through a long capture.
   */
  viewStartIndex: number | null;
  /** Animate the view window through the capture using sample dt as the clock. */
  tracePlay: boolean;
  /** 1 = realtime vs acquisition dt; 2 = twice as fast, etc. */
  tracePlaySpeed: number;
  /** Display-only trace smoothing. */
  waveformSmooth: WaveformSmoothMode;
  waveformSmoothWindow: number;
  warnings: string[];
  generator: GeneratorConfig;
  generatorSupported: boolean | null;
  generatorMessage: string | null;
  cursors: CursorState;
}

const listeners = new Set<() => void>();

let state: Store = {
  instrument: "scope",
  connection: "disconnected",
  deviceName: null,
  error: null,
  frame: null,
  captureMode: "frame",
  recording: false,
  recordPath: null,
  recordFrames: 0,
  recordBytes: 0,
  voltsPerDiv: 1,
  voltsOffset: 0,
  secondsPerDiv: 1e-4,
  linkSizeToTimebase: false,
  viewStartIndex: null,
  tracePlay: false,
  tracePlaySpeed: 1,
  waveformSmooth: "savitzky_golay",
  waveformSmoothWindow: 9,
  warnings: [],
  generator: {
    enabled: false,
    wave: "sine",
    frequency_hz: 1000,
    amplitude_v: 1,
    offset_v: 0,
    symmetry: 0.5,
  },
  generatorSupported: null,
  generatorMessage: null,
  cursors: { t1: 0.2, t2: 0.7, v1: -1, v2: 1 },
  capture: {
    channels: [
      {
        id: "A",
        kind: "analog",
        enabled: true,
        range_v: 5,
        offset_v: 0,
        scale: 1,
        attenuation: 1,
      },
      {
        id: "B",
        kind: "analog",
        enabled: false,
        range_v: 5,
        offset_v: 0,
        scale: 1,
        attenuation: 1,
      },
      // Logic off by default so Scope uses analog-only capture (CHA).
      // Enable D0–D7 on the Logic page / channel panel when needed.
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `D${i}`,
        kind: "logic" as const,
        enabled: false,
        range_v: null,
        offset_v: 0,
        scale: 1,
        attenuation: 1,
      })),
    ],
    sample_rate_hz: 1_000_000,
    capture_size: 1024,
    trigger: { source: "A", edge: "rising", level_v: 0, mode: "auto" },
  },
};

function emit() {
  for (const l of listeners) l();
}

export function getStore() {
  return state;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function patchStore(partial: Partial<Store>) {
  state = { ...state, ...partial };
  emit();
}

export function useInstrumentStore<T>(selector: (s: Store) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

/** Test helper: restore recording fields without reloading the module. */
export function resetStoreForTests() {
  patchStore({
    connection: "disconnected",
    recording: false,
    recordPath: null,
    recordFrames: 0,
    recordBytes: 0,
    error: null,
  });
}
