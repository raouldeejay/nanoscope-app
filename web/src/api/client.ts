import type { CaptureConfig, DeviceInfo, Frame, GeneratorConfig } from "./types";

const jsonHeaders = { "content-type": "application/json" };

export async function openDevice(backend: "simulator" | "protocol" = "simulator"): Promise<DeviceInfo> {
  const res = await fetch("/device/open", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ backend }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function closeDevice() {
  const res = await fetch("/device/close", { method: "POST" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function startCapture(config: CaptureConfig) {
  const res = await fetch("/capture/start", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ state: string; applied: CaptureConfig; warnings: string[] }>;
}

export async function stopCapture() {
  const res = await fetch("/capture/stop", { method: "POST" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getCaptureStatus() {
  const res = await fetch("/capture/status");
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ state: string; error: string | null }>;
}

export async function setGenerator(config: GeneratorConfig) {
  const res = await fetch("/generator", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{
    applied: GeneratorConfig;
    supported: boolean;
    message: string | null;
  }>;
}

export function connectFrames(onFrame: (frame: Frame) => void, onClose?: () => void): WebSocket {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/frames`);
  ws.onmessage = (ev) => {
    onFrame(JSON.parse(ev.data) as Frame);
  };
  ws.onclose = () => onClose?.();
  return ws;
}
