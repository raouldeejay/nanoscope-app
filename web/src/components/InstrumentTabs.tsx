import { patchStore, useInstrumentStore, type Instrument } from "../state/instrumentStore";

const TABS: { id: Instrument; label: string }[] = [
  { id: "scope", label: "Scope" },
  { id: "logic", label: "Logic" },
  { id: "wave", label: "Wave" },
];

export function InstrumentTabs() {
  const instrument = useInstrumentStore((s) => s.instrument);
  return (
    <nav className="instrument-tabs">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={instrument === t.id ? "active" : ""}
          onClick={() => patchStore({ instrument: t.id })}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}
