import {
  VDIV_PRESETS,
  autoDisplayScale,
  clampVoltsPerDiv,
  multiplyVoltsPerDiv,
} from "../displayScale";
import {
  MAX_CAPTURE_SIZE,
  TIME_PER_DIV_PRESETS,
  autoSecondsPerDiv,
  clampCaptureSize,
  clampSecondsPerDiv,
  fitSecondsPerDiv,
  formatSecondsPerDiv,
  multiplySecondsPerDiv,
  secondsPerDivFromSize,
  sizeFromSecondsPerDiv,
} from "../displayTimeScale";
import { formatAcquireWindow } from "../hooks/captureReapply";
import { getStore, patchStore, useInstrumentStore } from "../state/instrumentStore";
import {
  SMOOTH_WINDOWS,
  WAVEFORM_SMOOTH_MODES,
  clampSmoothWindow,
  type WaveformSmoothMode,
} from "../waveformSmooth";
import { NumberDraftField } from "./NumberDraftField";
import { SliderField } from "./SliderField";

export function TimebasePanel() {
  const rate = useInstrumentStore((s) => s.capture.sample_rate_hz);
  const size = useInstrumentStore((s) => s.capture.capture_size);
  const captureMode = useInstrumentStore((s) => s.captureMode);
  const vdiv = useInstrumentStore((s) => s.voltsPerDiv);
  const voff = useInstrumentStore((s) => s.voltsOffset);
  const sdiv = useInstrumentStore((s) => s.secondsPerDiv);
  const linkSize = useInstrumentStore((s) => s.linkSizeToTimebase);
  const smooth = useInstrumentStore((s) => s.waveformSmooth);
  const smoothWin = useInstrumentStore((s) => s.waveformSmoothWindow);
  const frame = useInstrumentStore((s) => s.frame);

  function analogSamples(): number[] {
    const analog =
      frame?.channels.find((c) => c.kind === "analog" && c.samples.length) ??
      frame?.channels.find((c) => c.kind === "analog");
    return analog?.samples ?? [];
  }

  function setVdiv(next: number) {
    patchStore({ voltsPerDiv: clampVoltsPerDiv(next) });
  }

  /** Commit s/div (clamp/snap). Linking is opt-in and only on commit. */
  function setSdiv(next: number) {
    const secondsPerDiv = clampSecondsPerDiv(next);
    const capture = getStore().capture;
    if (getStore().linkSizeToTimebase) {
      patchStore({
        secondsPerDiv,
        capture: {
          ...capture,
          capture_size: sizeFromSecondsPerDiv(secondsPerDiv, capture.sample_rate_hz),
        },
      });
    } else {
      patchStore({ secondsPerDiv });
    }
  }

  function setRate(sample_rate_hz: number) {
    const capture = getStore().capture;
    const rateHz = Math.max(1, sample_rate_hz);
    if (getStore().linkSizeToTimebase) {
      patchStore({
        capture: {
          ...capture,
          sample_rate_hz: rateHz,
          capture_size: sizeFromSecondsPerDiv(getStore().secondsPerDiv, rateHz),
        },
      });
    } else {
      patchStore({ capture: { ...capture, sample_rate_hz: rateHz } });
    }
  }

  function setSize(capture_size: number) {
    const sizeN = clampCaptureSize(capture_size);
    const capture = getStore().capture;
    if (getStore().linkSizeToTimebase) {
      patchStore({
        capture: { ...capture, capture_size: sizeN },
        secondsPerDiv: secondsPerDivFromSize(sizeN, capture.sample_rate_hz),
      });
    } else {
      patchStore({ capture: { ...capture, capture_size: sizeN } });
    }
  }

  /** One-shot: Size := screen span at current s/div × rate (does not enable live link). */
  function matchSizeToTimebase() {
    const capture = getStore().capture;
    patchStore({
      capture: {
        ...capture,
        capture_size: sizeFromSecondsPerDiv(getStore().secondsPerDiv, capture.sample_rate_hz),
      },
    });
  }

  function autoVertical() {
    const scale = autoDisplayScale(analogSamples());
    patchStore({ voltsPerDiv: scale.voltsPerDiv, voltsOffset: scale.voltsOffset });
  }

  function autoHorizontal() {
    const samples = analogSamples();
    const dt = frame?.dt ?? 1 / Math.max(1, rate);
    const n = samples.length || size;
    const next = samples.length ? autoSecondsPerDiv(samples, dt) : fitSecondsPerDiv(n, dt);
    setSdiv(next);
  }

  function fitHorizontal() {
    const samples = analogSamples();
    const dt = frame?.dt ?? 1 / Math.max(1, rate);
    const n = samples.length || size;
    patchStore({ secondsPerDiv: fitSecondsPerDiv(n, dt) });
  }

  const sdivMin = TIME_PER_DIV_PRESETS[0]!;
  const sdivMax = TIME_PER_DIV_PRESETS[TIME_PER_DIV_PRESETS.length - 1]!;
  const sdivIndex = Math.max(
    0,
    TIME_PER_DIV_PRESETS.findIndex((p) => p >= sdiv - Number.EPSILON),
  );
  const sdivSliderIndex = sdivIndex < 0 ? TIME_PER_DIV_PRESETS.length - 1 : sdivIndex;

  return (
    <section className="panel">
      <h3>Timebase</h3>
      <p className="muted" style={{ margin: "0 0 0.5rem", fontSize: "0.72rem", lineHeight: 1.35 }}>
        <strong>Size</strong> = samples captured from the device (changes re-arm Run).{" "}
        <strong>s/div</strong> = display zoom into that buffer — same time/div can look identical
        until you <em>Fit</em> or zoom. <em>Match Size</em> once aligns buffer length to the
        current s/div. Live link is off by default.
      </p>
      <label className="row">
        Rate (Hz)
        <NumberDraftField value={rate} min={1} step={1} onCommit={setRate} />
      </label>
      <p className="hint" style={{ margin: "0 0 0.45rem" }}>
        Nano soft path: 1&nbsp;MHz is exact (40&nbsp;MHz÷40). Practical max ≈5&nbsp;MS/s on CHA;
        higher requests clamp. Stream dumps are USB-bound, not continuous ADC streaming.
      </p>
      <label className="row">
        Size
        <NumberDraftField
          value={size}
          min={16}
          max={MAX_CAPTURE_SIZE}
          step={1}
          onCommit={setSize}
          title="Hardware capture length in samples"
        />
      </label>
      <p className="hint" style={{ margin: "0 0 0.55rem" }} title="Acquire window = Size / Rate">
        {formatAcquireWindow(size, rate)}
        {captureMode === "stream" && size > 256 ? " · Stream caps Size at 256" : ""}
      </p>
      <label className="row slider-field">
        <span>s/div</span>
        <input
          type="range"
          min={0}
          max={TIME_PER_DIV_PRESETS.length - 1}
          step={1}
          value={sdivSliderIndex}
          onChange={(e) => setSdiv(TIME_PER_DIV_PRESETS[Number(e.target.value)]!)}
        />
        <NumberDraftField
          value={sdiv}
          min={sdivMin}
          max={sdivMax}
          step="any"
          onCommit={setSdiv}
          title={formatSecondsPerDiv(sdiv)}
        />
      </label>
      <div className="row muted" style={{ marginTop: "-0.25rem" }}>
        <span>{formatSecondsPerDiv(sdiv)}/div</span>
      </div>
      <div className="row vdiv-actions">
        <button
          type="button"
          onClick={() => setSdiv(multiplySecondsPerDiv(sdiv, 0.5))}
          title="Faster timebase (zoom in)"
        >
          ×½
        </button>
        <button
          type="button"
          onClick={() => setSdiv(multiplySecondsPerDiv(sdiv, 2))}
          title="Slower timebase (zoom out)"
        >
          ×2
        </button>
        <button type="button" onClick={autoHorizontal} title="~4 cycles via median zero-crossing period">
          Auto
        </button>
        <button type="button" onClick={fitHorizontal} title="Show full capture on screen">
          Fit
        </button>
        <button
          type="button"
          onClick={matchSizeToTimebase}
          title="Set Size so one screen at this s/div fills the buffer"
        >
          Match Size
        </button>
      </div>
      <label className="row">
        <span title="When on, changing s/div also updates Size (and Size updates s/div)">
          Live link Size ↔ s/div
        </span>
        <input
          type="checkbox"
          checked={linkSize}
          onChange={(e) => {
            const on = e.target.checked;
            patchStore({ linkSizeToTimebase: on });
            if (on) matchSizeToTimebase();
          }}
        />
      </label>

      <SliderField
        label="V/div"
        value={vdiv}
        min={VDIV_PRESETS[0]!}
        max={VDIV_PRESETS[VDIV_PRESETS.length - 1]!}
        step={0.05}
        onChange={setVdiv}
      />
      <label className="row">
        Offset (V)
        <NumberDraftField
          value={voff}
          step={0.1}
          onCommit={(n) => patchStore({ voltsOffset: n })}
        />
      </label>
      <div className="row vdiv-actions">
        <button type="button" onClick={() => setVdiv(multiplyVoltsPerDiv(vdiv, 0.5))} title="Zoom in">
          ×½
        </button>
        <button type="button" onClick={() => setVdiv(multiplyVoltsPerDiv(vdiv, 2))} title="Zoom out">
          ×2
        </button>
        <button type="button" onClick={autoVertical} title="Fit and center latest frame">
          Auto
        </button>
        <button type="button" onClick={() => patchStore({ voltsOffset: 0 })} title="Reset vertical center to 0 V">
          0 V
        </button>
      </div>

      <h3 className="panel-sub">Display smooth</h3>
      <label className="row">
        Algorithm
        <select
          value={smooth}
          onChange={(e) =>
            patchStore({ waveformSmooth: e.target.value as WaveformSmoothMode })
          }
          title="Display-only; measurements still use raw samples"
        >
          {WAVEFORM_SMOOTH_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        Window
        <select
          value={smoothWin}
          disabled={smooth === "off"}
          onChange={(e) =>
            patchStore({ waveformSmoothWindow: clampSmoothWindow(Number(e.target.value)) })
          }
        >
          {SMOOTH_WINDOWS.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
