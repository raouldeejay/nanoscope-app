export type ChannelKind = "analog" | "logic";

export interface ChannelConfig {
  id: string;
  kind: ChannelKind;
  enabled: boolean;
  range_v: number | null;
  offset_v: number;
  scale: number;
  attenuation: number;
}

export interface CaptureConfig {
  channels: ChannelConfig[];
  sample_rate_hz: number;
  capture_size: number;
  trigger: {
    source: string;
    edge: "rising" | "falling" | "level";
    level_v: number | null;
    mode: "auto" | "normal" | "single";
  } | null;
}

export interface ChannelSamples {
  id: string;
  kind: ChannelKind;
  samples: number[];
}

export interface Frame {
  t0: number;
  dt: number;
  channels: ChannelSamples[];
}

export interface DeviceInfo {
  id: string;
  name: string;
  backend: string;
}

export interface GeneratorConfig {
  enabled: boolean;
  wave: "sine" | "ramp" | "step" | "exponent";
  frequency_hz: number;
  amplitude_v: number;
  offset_v: number;
  symmetry: number;
}
