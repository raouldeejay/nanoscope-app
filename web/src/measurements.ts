export interface CursorState {
  t1: number; // sample index fraction 0..1
  t2: number;
  v1: number; // volts
  v2: number;
}

export function deltaTime(cursors: CursorState, sampleCount: number, dt: number): number {
  const i1 = cursors.t1 * Math.max(0, sampleCount - 1);
  const i2 = cursors.t2 * Math.max(0, sampleCount - 1);
  return (i2 - i1) * dt;
}

export function frequencyFromDelta(dtSeconds: number): number | null {
  if (dtSeconds === 0) return null;
  return 1 / Math.abs(dtSeconds);
}

export function deltaVoltage(cursors: CursorState, attenuation: number): number {
  return (cursors.v2 - cursors.v1) * attenuation;
}

export function peakToPeak(samples: number[], attenuation: number): number | null {
  if (!samples.length) return null;
  let min = samples[0]!;
  let max = samples[0]!;
  for (const s of samples) {
    if (s < min) min = s;
    if (s > max) max = s;
  }
  return (max - min) * attenuation;
}
