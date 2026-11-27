import { useSyncExternalStore } from "react";
import type { CaptureConfig, Frame, GeneratorConfig } from "../api/types";
import type { CursorState } from "../measurements";

export type Instrument = "scope" | "logic" | "wave";
export type ConnState = "disconnected" | "connecting" | "ready" | "capturing" | "error";

interface Store {
  instrument: Instrument;
  connection: ConnState;
  deviceName: string | null;
  error: string | null;
  frame: Frame | null;
  capture: CaptureConfig;
  voltsPerDiv: number;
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
  voltsPerDiv: 1,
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
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `D${i}`,
        kind: "logic" as const,
        enabled: i < 4,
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
