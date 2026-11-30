import type { CaptureConfig, DeviceInfo, Frame, GeneratorConfig } from "./types";

const jsonHeaders = { "content-type": "application/json" };

async function readError(res: Response): Promise<string> {
  return res.text();
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: body === undefined ? undefined : jsonHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<T>;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<T>;
}

export async function openDevice(backend: "simulator" | "protocol" = "simulator"): Promise<DeviceInfo> {
  return postJson<DeviceInfo>("/device/open", { backend });
}

export async function closeDevice() {
  return postJson("/device/close");
}

type CaptureStartResult = { state: string; applied: CaptureConfig; warnings: string[] };

export async function startCapture(config: CaptureConfig) {
  return postJson<CaptureStartResult>("/capture/start", config);
}

export async function startStreamCapture(config: CaptureConfig) {
  return postJson<CaptureStartResult>("/capture/stream/start", config);
}

export async function stopCapture() {
  return postJson("/capture/stop");
}

export async function getCaptureStatus() {
  return getJson<{ state: string; error: string | null; mode?: string }>("/capture/status");
}

export type RecordStatus = {
  recording: boolean;
  path: string | null;
  frames: number;
  bytes: number;
  started_at: number | null;
  stopped_at: number | null;
  error: string | null;
};

export async function startRecord(path?: string) {
  return postJson<RecordStatus>("/capture/record/start", path ? { path } : {});
}

export async function stopRecord() {
  return postJson<RecordStatus>("/capture/record/stop");
}

export async function getRecordStatus() {
  return getJson<RecordStatus>("/capture/record/status");
}

export async function setGenerator(config: GeneratorConfig) {
  return postJson<{
    applied: GeneratorConfig;
    supported: boolean;
    message: string | null;
  }>("/generator", config);
}

export function connectFrames(onFrame: (frame: Frame) => void, onClose?: () => void): WebSocket {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/frames`);
  // Coalesce to display refresh: apply only the latest frame per animation
  // frame so a fast producer does not stall React/canvas at a lower effective Hz.
  let pending: Frame | null = null;
  let raf = 0;
  const flush = () => {
    raf = 0;
    if (pending) {
      const frame = pending;
      pending = null;
      onFrame(frame);
    }
  };
  ws.onmessage = (ev) => {
    pending = JSON.parse(ev.data) as Frame;
    if (!raf) raf = requestAnimationFrame(flush);
  };
  ws.onclose = () => {
    if (raf) cancelAnimationFrame(raf);
    onClose?.();
  };
  return ws;
}
