import { openDevice, stopCapture } from "../api/client";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

export function ConnectionBar() {
  const connection = useInstrumentStore((s) => s.connection);
  const deviceName = useInstrumentStore((s) => s.deviceName);
  const error = useInstrumentStore((s) => s.error);

  async function connect(backend: "simulator" | "protocol") {
    patchStore({ connection: "connecting", error: null });
    try {
      const info = await openDevice(backend);
      patchStore({ connection: "ready", deviceName: info.name });
    } catch (e) {
      patchStore({ connection: "error", error: String(e) });
    }
  }

  async function disconnect() {
    try {
      if (getStore().connection === "capturing") await stopCapture();
    } catch {
      /* ignore */
    }
    patchStore({ connection: "disconnected", deviceName: null, frame: null });
  }

  return (
    <header className="connection-bar">
      <div className="brand">
        <span className="brand-mark">Nanoscope</span>
        <span className="brand-sub">BS10</span>
      </div>
      <div className="conn-status" data-state={connection}>
        <span className="dot" />
        {connection}
        {deviceName ? ` · ${deviceName}` : ""}
      </div>
      <div className="conn-actions">
        <button type="button" onClick={() => connect("simulator")} disabled={connection === "connecting"}>
          Simulator
        </button>
        <button type="button" onClick={() => connect("protocol")} disabled={connection === "connecting"}>
          Nano USB
        </button>
        <button type="button" onClick={disconnect} disabled={connection === "disconnected"}>
          Disconnect
        </button>
      </div>
      {error ? <div className="error-line">{error}</div> : null}
    </header>
  );
}
