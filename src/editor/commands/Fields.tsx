import type { ReactNode } from 'react';

export function Field({ label, children, grow = 1 }: { label: string; children: ReactNode; grow?: number }) {
  return (
    <label style={{ flex: `${grow} 1 110px`, minWidth: 0 }}>
      <span className="lab">{label}</span>
      {children}
    </label>
  );
}

export function Pick<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <Field label={label}>
      <select className="in" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function Num({ label, value, onChange, min = 0, max, step = 0.1, unit }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  return (
    <Field label={unit ? `${label} (${unit})` : label}>
      <input className="in" aria-label={label} type="number" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Math.max(min, Math.min(max ?? Infinity, Number(e.target.value))))} />
    </Field>
  );
}
