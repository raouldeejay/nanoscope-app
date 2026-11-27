import { ConnectionBar } from "./components/ConnectionBar";
import { InstrumentTabs } from "./components/InstrumentTabs";
import { LogicPage } from "./pages/LogicPage";
import { ScopePage } from "./pages/ScopePage";
import { WavePage } from "./pages/WavePage";
import { useInstrumentStore } from "./state/instrumentStore";

export function App() {
  const instrument = useInstrumentStore((s) => s.instrument);

  return (
    <div className="app-shell">
      <ConnectionBar />
      <InstrumentTabs />
      <main>
        {instrument === "scope" ? <ScopePage /> : null}
        {instrument === "logic" ? <LogicPage /> : null}
        {instrument === "wave" ? <WavePage /> : null}
      </main>
    </div>
  );
}
