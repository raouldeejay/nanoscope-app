import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

export function ChannelPanel() {
  const channels = useInstrumentStore((s) => s.capture.channels);

  function toggle(id: string) {
    const capture = getStore().capture;
    patchStore({
      capture: {
        ...capture,
        channels: capture.channels.map((c) =>
          c.id === id ? { ...c, enabled: !c.enabled } : c,
        ),
      },
    });
  }

  return (
    <section className="panel">
      <h3>Channels</h3>
      <p className="muted" style={{ margin: "0 0 0.45rem", fontSize: "0.72rem" }}>
        While Run is active, enabling a probe re-arms capture (A+B uses chop; A+logic uses the
        6&nbsp;KiB dual buffer). Expect a short pause before the next frames.
      </p>
      {channels.map((ch) => (
        <label key={ch.id} className="row">
          <input type="checkbox" checked={ch.enabled} onChange={() => toggle(ch.id)} />
          <span className={`ch ch-${ch.id}`}>{ch.id}</span>
          <span className="muted">{ch.kind}</span>
        </label>
      ))}
    </section>
  );
}
