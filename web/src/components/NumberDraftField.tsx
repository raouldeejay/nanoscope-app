import { useEffect, useState } from "react";

interface Props {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | "any";
  title?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Number input that keeps a string draft while focused so typing
 * (e.g. clearing the field, intermediate "1e-") is not clamped away.
 * Commits on blur or Enter.
 */
export function NumberDraftField({
  value,
  onCommit,
  min,
  max,
  step = "any",
  title,
  disabled,
  className,
}: Props) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  function commit() {
    const n = Number(draft);
    if (!Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    onCommit(n);
  }

  return (
    <input
      className={className}
      type="number"
      min={min}
      max={max}
      step={step}
      title={title}
      disabled={disabled}
      value={focused ? draft : value}
      onFocus={() => {
        setFocused(true);
        setDraft(String(value));
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}
