import { NumberDraftField } from "./NumberDraftField";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function SliderField({ label, value, min, max, step, onChange }: Props) {
  return (
    <label className="row slider-field">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <NumberDraftField value={value} min={min} max={max} step={step} onCommit={onChange} />
    </label>
  );
}
