import { CaptureModePanel } from "../components/CaptureModePanel";
import { ChannelPanel } from "../components/ChannelPanel";
import { GeneratorPanel } from "../components/GeneratorPanel";
import { LogicLanes } from "../components/LogicLanes";
import { RecordPanel } from "../components/RecordPanel";
import { TimebasePanel } from "../components/TimebasePanel";
import { useCaptureSession } from "../hooks/useCaptureSession";
import { useInstrumentStore } from "../state/instrumentStore";

export function LogicPage() {
  const frame = useInstrumentStore((s) => s.frame);
  const secondsPerDiv = useInstrumentStore((s) => s.secondsPerDiv);
  const viewStartIndex = useInstrumentStore((s) => s.viewStartIndex);
  const { run, stop, canRun, canStop } = useCaptureSession("channels");

  return (
    <div className="scope-layout">
      <div className="display">
        <LogicLanes
          frame={frame}
          secondsPerDiv={secondsPerDiv}
          viewStartIndex={viewStartIndex}
        />
        <div className="run-bar">
          <button type="button" className="primary" onClick={run} disabled={!canRun}>
            Run
          </button>
          <button type="button" onClick={stop} disabled={!canStop}>
            Stop
          </button>
        </div>
      </div>
      <aside className="side">
        <CaptureModePanel />
        <RecordPanel />
        <ChannelPanel />
        <TimebasePanel />
        <GeneratorPanel compact />
      </aside>
    </div>
  );
}
