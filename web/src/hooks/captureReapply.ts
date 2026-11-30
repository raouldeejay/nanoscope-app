export type CaptureReapply = "channels" | "sizeRateChannels";

/** Decide whether a live Run should restart after a store change. */
export function shouldReapplyCapture(args: {
  reapply: CaptureReapply;
  channelsChanged: boolean;
  sizeChanged: boolean;
  rateChanged: boolean;
}): boolean {
  if (args.channelsChanged) return true;
  if (args.reapply !== "sizeRateChannels") return false;
  // Size/Rate always re-arm hardware while capturing (not only when live-linked
  // to s/div). Display zoom stays on s/div; Fit shows the whole new buffer.
  return args.sizeChanged || args.rateChanged;
}

/** Human-readable acquire window for the Size/Rate readout. */
export function formatAcquireWindow(captureSize: number, sampleRateHz: number): string {
  const n = Math.max(0, Math.round(captureSize));
  const rate = Math.max(1, sampleRateHz);
  const seconds = n / rate;
  let time: string;
  if (seconds >= 1) time = `${seconds.toFixed(3)} s`;
  else if (seconds >= 1e-3) time = `${(seconds * 1e3).toFixed(2)} ms`;
  else if (seconds >= 1e-6) time = `${(seconds * 1e6).toFixed(1)} µs`;
  else time = `${(seconds * 1e9).toFixed(0)} ns`;
  return `${n} sa · ${time} @ ${Math.round(rate).toLocaleString("en-US")} Hz`;
}
