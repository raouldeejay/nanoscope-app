import { useEffect, useRef } from "react";
import {
  connectFrames,
  getCaptureStatus,
  startCapture,
  startStreamCapture,
  stopCapture,
} from "../api/client";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";
import { shouldReapplyCapture, type CaptureReapply } from "./captureReapply";

export type { CaptureReapply };

/**
 * Shared Run/Stop + /ws/frames lifecycle for Scope and Logic pages.
 */
export function useCaptureSession(reapply: CaptureReapply = "channels") {
  const connection = useInstrumentStore((s) => s.connection);
  const warnings = useInstrumentStore((s) => s.warnings);
  const captureSize = useInstrumentStore((s) => s.capture.capture_size);
  const sampleRate = useInstrumentStore((s) => s.capture.sample_rate_hz);
  const channelKey = useInstrumentStore((s) =>
    s.capture.channels
      .filter((c) => c.enabled)
      .map((c) => c.id)
      .join(","),
  );

  const wsRef = useRef<WebSocket | null>(null);
  const intentionalCloseRef = useRef(false);
  /** True while startCapture/startStream is in flight — ignore WS teardown from the prior run. */
  const rearmingRef = useRef(false);
  const runRef = useRef<() => Promise<void>>(async () => {});
  const liveRef = useRef<{ size: number; rate: number; channels: string } | null>(null);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (connection !== "capturing") {
      liveRef.current = null;
      return;
    }
    const prev = liveRef.current;
    liveRef.current = { size: captureSize, rate: sampleRate, channels: channelKey };
    if (!prev) return;
    const channelsChanged = prev.channels !== channelKey;
    const sizeChanged = prev.size !== captureSize;
    const rateChanged = prev.rate !== sampleRate;
    if (
      !shouldReapplyCapture({
        reapply,
        channelsChanged,
        sizeChanged,
        rateChanged,
      })
    ) {
      return;
    }
    const t = window.setTimeout(() => {
      void runRef.current();
    }, 280);
    return () => window.clearTimeout(t);
  }, [captureSize, sampleRate, channelKey, connection, reapply]);

  function attachFrames() {
    const prev = wsRef.current;
    const ws = connectFrames(
      (f) => patchStore({ frame: f }),
      async () => {
        if (intentionalCloseRef.current || rearmingRef.current) return;
        if (wsRef.current !== ws) return;
        try {
          const status = await getCaptureStatus();
          if (status.state === "error") {
            patchStore({
              connection: "error",
              error: status.error ?? "capture failed",
            });
          } else if (status.state === "idle") {
            patchStore({ connection: "ready" });
          }
        } catch {
          patchStore({ connection: "error", error: "capture stream closed" });
        }
      },
    );
    wsRef.current = ws;
    // Close previous after the new socket exists so the agent grace window
    // sees a subscriber and does not stop capture on re-Run.
    prev?.close();
  }

  async function run() {
    const { capture, captureMode } = getStore();
    rearmingRef.current = true;
    intentionalCloseRef.current = false;
    try {
      const result =
        captureMode === "stream"
          ? await startStreamCapture(capture)
          : await startCapture(capture);
      patchStore({
        connection: "capturing",
        warnings: result.warnings,
        capture: result.applied,
        error: null,
      });
      attachFrames();
    } catch (e) {
      patchStore({ connection: "error", error: String(e) });
    } finally {
      rearmingRef.current = false;
    }
  }
  runRef.current = run;

  async function stop() {
    intentionalCloseRef.current = true;
    try {
      await stopCapture();
    } catch {
      /* ignore */
    }
    wsRef.current?.close();
    wsRef.current = null;
    patchStore({ connection: "ready" });
  }

  // Allow Run after a capture error so Stream can recover without reconnecting.
  const canRun =
    connection === "ready" || connection === "capturing" || connection === "error";
  const canStop = connection === "capturing";

  return { connection, warnings, run, stop, canRun, canStop };
}
