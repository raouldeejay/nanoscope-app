import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";

export function TriggerPanel() {
  const trigger = useInstrumentStore((s) => s.capture.trigger);

  if (!trigger) return null;

  return (
    <section className="panel">
      <h3>Trigger</h3>
      <label className="row">
        Source
        <select
          value={trigger.source}
          onChange={(e) =>
            patchStore({
              capture: {
                ...getStore().capture,
                trigger: { ...trigger, source: e.target.value },
              },
            })
          }
        >
          <option value="A">A</option>
          <option value="B">B</option>
        </select>
      </label>
      <label className="row">
        Edge
        <select
          value={trigger.edge}
          onChange={(e) =>
            patchStore({
              capture: {
                ...getStore().capture,
                trigger: {
                  ...trigger,
                  edge: e.target.value as "rising" | "falling" | "level",
                },
              },
            })
          }
        >
          <option value="rising">rising</option>
          <option value="falling">falling</option>
          <option value="level">level</option>
        </select>
      </label>
      <label className="row">
        Mode
        <select
          value={trigger.mode}
          onChange={(e) =>
            patchStore({
              capture: {
                ...getStore().capture,
                trigger: {
                  ...trigger,
                  mode: e.target.value as "auto" | "normal" | "single",
                },
              },
            })
          }
        >
          <option value="auto">auto</option>
          <option value="normal">normal</option>
          <option value="single">single</option>
        </select>
      </label>
    </section>
  );
}
