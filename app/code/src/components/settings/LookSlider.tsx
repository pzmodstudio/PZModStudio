import React from 'react';

export const LookSlider: React.FC<{ label: string; value: number; min: number; max: number; step?: number; unit: string; disabled?: boolean; onChange: (v: number) => void }> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  disabled,
  onChange,
}) => (
  <label className={`pz-body flex items-center gap-3 max-w-2xl text-xs text-slate-300 ${disabled ? 'opacity-50' : ''}`}>
    <span className="w-44 shrink-0">{label}</span>
    <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="pz-range flex-1 min-w-0 max-w-sm accent-amber-500 cursor-pointer" />
    <span className="w-12 text-right font-mono text-slate-400">
      {value}
      {unit}
    </span>
  </label>
);
