import React from 'react';

const FILL_CLASSES = {
  awaiting: 'bg-zinc-300',
  normal: 'bg-emerald-500',
  low: 'bg-sky-500',
  high: 'bg-amber-500',
  critical: 'bg-red-500',
};

const THUMB_CLASSES = {
  awaiting: 'bg-zinc-400 border-white',
  normal: 'bg-emerald-600 border-white shadow-[0_0_0_2px_rgba(16,185,129,0.28)]',
  low: 'bg-sky-600 border-white shadow-[0_0_0_2px_rgba(14,165,233,0.28)]',
  high: 'bg-amber-600 border-white shadow-[0_0_0_2px_rgba(245,158,11,0.28)]',
  critical: 'bg-red-600 border-white shadow-[0_0_0_2px_rgba(239,68,68,0.32)]',
};

function clampPct(val, min, max) {
  if (max <= min) return 0;
  return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
}

export function RangeGauge({
  value,
  scaleMin,
  scaleMax,
  normalMin,
  normalMax,
  status = 'awaiting',
}) {
  const num = Number(value);
  const hasValue = value !== '' && value !== null && value !== undefined && !Number.isNaN(num);

  const normStart = clampPct(normalMin, scaleMin, scaleMax);
  const normEnd = clampPct(normalMax, scaleMin, scaleMax);
  const normWidth = Math.max(8, normEnd - normStart);
  const markerPct = hasValue ? clampPct(num, scaleMin, scaleMax) : normStart + normWidth / 2;

  return (
    <div className="space-y-1" aria-hidden="true">
      <div className="relative h-2 rounded-full bg-zinc-200/80 overflow-visible">
        {/* Shaded normal reference band */}
        <div
          className="absolute top-0 bottom-0 rounded-full bg-emerald-200/75"
          style={{ left: `${normStart}%`, width: `${normWidth}%` }}
        />
        {/* Active animated fill */}
        {hasValue && (
          <div
            className={`absolute top-0 bottom-0 left-0 rounded-full transition-all duration-300 ease-out opacity-70 ${
              FILL_CLASSES[status] || FILL_CLASSES.awaiting
            }`}
            style={{ width: `${markerPct}%` }}
          />
        )}
        {/* Marker thumb */}
        {hasValue && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 transition-all duration-300 ease-out ${
              THUMB_CLASSES[status] || THUMB_CLASSES.awaiting
            }`}
            style={{ left: `${markerPct}%` }}
          />
        )}
      </div>
    </div>
  );
}
