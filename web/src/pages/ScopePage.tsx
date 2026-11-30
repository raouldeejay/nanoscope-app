import { CaptureModePanel } from "../components/CaptureModePanel";
import { ChannelPanel } from "../components/ChannelPanel";
import { CursorReadouts } from "../components/CursorReadouts";
import { GeneratorPanel } from "../components/GeneratorPanel";
import { LogicLanes } from "../components/LogicLanes";
import { RecordPanel } from "../components/RecordPanel";
import { TimebasePanel } from "../components/TimebasePanel";
import { TracePlayback } from "../components/TracePlayback";
import { TriggerPanel } from "../components/TriggerPanel";
import { WaveformCanvas } from "../components/WaveformCanvas";
import { useCaptureSession } from "../hooks/useCaptureSession";
import { useInstrumentStore } from "../state/instrumentStore";

export function ScopePage() {
  const frame = useInstrumentStore((s) => s.frame);
  const voltsPerDiv = useInstrumentStore((s) => s.voltsPerDiv);
  const voltsOffset = useInstrumentStore((s) => s.voltsOffset);
  const secondsPerDiv = useInstrumentStore((s) => s.secondsPerDiv);
  const viewStartIndex = useInstrumentStore((s) => s.viewStartIndex);
  const waveformSmooth = useInstrumentStore((s) => s.waveformSmooth);
  const waveformSmoothWindow = useInstrumentStore((s) => s.waveformSmoothWindow);
  const cursors = useInstrumentStore((s) => s.cursors);
  const { warnings, run, stop, canRun, canStop } = useCaptureSession("sizeRateChannels");

  return (
    <div className="scope-layout">
      <div className="display">
        <WaveformCanvas
          frame={frame}
          voltsPerDiv={voltsPerDiv}
          voltsOffset={voltsOffset}
          secondsPerDiv={secondsPerDiv}
          viewStartIndex={viewStartIndex}
          waveformSmooth={waveformSmooth}
          waveformSmoothWindow={waveformSmoothWindow}
          cursors={cursors}
        />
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
          {warnings.length ? <span className="warn">{warnings.join("; ")}</span> : null}
        </div>
      </div>
      <aside className="side">
        <CaptureModePanel />
        <RecordPanel />
        <ChannelPanel />
        <TimebasePanel />
        <TracePlayback />
        <TriggerPanel />
        <CursorReadouts frame={frame} />
        <GeneratorPanel compact />
      </aside>
    </div>
  );
}
