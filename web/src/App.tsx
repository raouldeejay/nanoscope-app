import { ConnectionBar } from "./components/ConnectionBar";
import { InstrumentTabs } from "./components/InstrumentTabs";
import { ScopePage } from "./pages/ScopePage";
import { useInstrumentStore } from "./state/instrumentStore";

export function App() {
  const instrument = useInstrumentStore((s) => s.instrument);

  return (
    <div className="app-shell">
      <ConnectionBar />
      <InstrumentTabs />
      <main>
        {instrument === "scope" ? <ScopePage /> : null}
        {instrument === "logic" ? (
          <p className="placeholder">Logic instrument — coming next.</p>
        ) : null}
        {instrument === "wave" ? (
          <p className="placeholder">Wave generator — coming next.</p>
        ) : null}
      </main>
    </div>
  );
}
