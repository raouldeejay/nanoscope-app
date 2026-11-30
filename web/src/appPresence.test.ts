import { afterEach, describe, expect, it, vi } from "vitest";
import { startAppPresence, uiPresenceUrl } from "./appPresence";

describe("appPresence", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds /ws/ui url", () => {
    expect(uiPresenceUrl("127.0.0.1:8787", "http:")).toBe("ws://127.0.0.1:8787/ws/ui");
    expect(uiPresenceUrl("example.test", "https:")).toBe("wss://example.test/ws/ui");
  });

  it("startAppPresence opens WebSocket to /ws/ui", () => {
    const instances: { url: string; close: () => void }[] = [];
    class FakeWS {
      url: string;
      onclose: ((ev?: unknown) => void) | null = null;
      constructor(url: string) {
        this.url = url;
        instances.push(this);
      }
      close() {
        this.onclose?.();
      }
    }

    const stop = startAppPresence(FakeWS as unknown as new (url: string) => WebSocket);
    expect(instances).toHaveLength(1);
    expect(instances[0]!.url).toMatch(/\/ws\/ui$/);
    stop();
  });
});
