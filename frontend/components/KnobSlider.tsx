import React from 'react';

export type AccentTone = 'cyan' | 'amber' | 'rose' | 'emerald' | 'violet' | 'fuchsia';

interface KnobSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: AccentTone;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

const ACCENT_FILL: Record<AccentTone, string> = {
  cyan: 'fill-cyan-400',
  amber: 'fill-amber-400',
  rose: 'fill-rose-400',
  emerald: 'fill-emerald-400',
  violet: 'fill-violet-400',
  fuchsia: 'fill-fuchsia-400',
};

const ACCENT_TEXT: Record<AccentTone, string> = {
  cyan: 'text-cyan-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
  emerald: 'text-emerald-300',
  violet: 'text-violet-300',
  fuchsia: 'text-fuchsia-300',
};

export const KnobSlider: React.FC<KnobSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  accent = 'cyan',
  formatValue,
  onChange,
}) => {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const pct = ratio * 100;

  const displayStr = formatValue
    ? formatValue(value)
    : step >= 1
      ? `${Math.round(value)}${unit}`
      : step >= 0.1
        ? `${value.toFixed(1)}${unit}`
        : `${value.toFixed(2)}${unit}`;

  return (
    <div className="group flex flex-col gap-1.5 select-none">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium tracking-tight group-hover:text-white transition-colors">
          {label}
        </span>
        <span className={`font-mono text-[11px] font-semibold ${ACCENT_TEXT[accent]}`}>
          {displayStr}
        </span>
      </div>

      <div className="relative h-4 flex items-center rounded-full transition-shadow focus-within:ring-2 focus-within:ring-cyan-400/70 focus-within:ring-offset-2 focus-within:ring-offset-slate-950">
        <svg
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          className="w-full h-2 rounded-full overflow-hidden bg-slate-800/95 ring-1 ring-slate-700/70"
          aria-hidden="true"
        >
          <rect x="0" y="0" width={pct} height="8" className={ACCENT_FILL[accent]} />
          <rect
            x={Math.max(0, pct - 1.5)}
            y="0"
            width="2"
            height="8"
            className="fill-white"
          />
        </svg>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          aria-valuetext={displayStr}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize focus-visible:outline-none"
        />
      </div>
    </div>
  );
};
