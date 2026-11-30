import React, { useEffect, useRef } from 'react';
import { InfoCircleIcon, MinusIcon, PlusIcon } from './NurseIcons';
import { RangeGauge } from './RangeGauge';
import { StatusChip } from './StatusChip';

const ICON_TONES = {
  rose: 'bg-rose-100/90 text-rose-600 border-rose-200/80',
  amber: 'bg-amber-100/90 text-amber-600 border-amber-200/80',
  violet: 'bg-[#F2EEFE] text-[#7C5CFC] border-[#DDD6FE]',
  blue: 'bg-blue-100/90 text-blue-600 border-blue-200/80',
};

const CARD_SURFACE_BY_STATUS = {
  awaiting: 'border-zinc-200/80 bg-zinc-50/75',
  normal: 'border-emerald-200 bg-emerald-50/35 shadow-[0_0_0_1px_rgba(16,185,129,0.08)]',
  low: 'border-sky-200 bg-sky-50/40 shadow-[0_0_0_1px_rgba(14,165,233,0.10)]',
  high: 'border-amber-200 bg-amber-50/45 shadow-[0_0_0_1px_rgba(245,158,11,0.10)]',
  critical: 'border-red-200 bg-red-50/45 shadow-[0_0_0_1px_rgba(239,68,68,0.12)]',
};

export function VitalCard({
  id,
  name,
  label,
  icon: Icon,
  iconTone = 'rose',
  rangeBadge,
  unit,
  placeholder,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 300,
  baselineDefault = 75,
  scaleMin,
  scaleMax,
  normalMin,
  normalMax,
  inputMode = 'numeric',
  meta,
  helperTooltip,
  className = '',
  compact = false,
}) {
  const holdTimeoutRef = useRef(null);
  const holdIntervalRef = useRef(null);
  const latestValRef = useRef(value);
  latestValRef.current = value;

  function stopHold() {
    if (holdTimeoutRef.current) {
      clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }

  useEffect(() => stopHold, []);

  function applyStep(direction) {
    const raw = latestValRef.current;
    const parsed = Number(raw);
    const current = raw === '' || Number.isNaN(parsed) ? baselineDefault : parsed;
    const nextRaw = raw === '' ? baselineDefault : current + direction * step;
    const clamped = Math.min(max, Math.max(min, nextRaw));
    const formatted = step < 1 ? Number(clamped.toFixed(1)).toString() : String(Math.round(clamped));
    onChange(formatted);
  }

  function startHold(direction) {
    stopHold();
    applyStep(direction);
    holdTimeoutRef.current = setTimeout(() => {
      holdIntervalRef.current = setInterval(() => {
        applyStep(direction);
      }, 85);
    }, 360);
  }

  const status = meta?.status || 'awaiting';
  const statusLabel = meta?.chipLabel || 'Awaiting';
  const surfaceCls = CARD_SURFACE_BY_STATUS[status] || CARD_SURFACE_BY_STATUS.awaiting;
  const iconCls = ICON_TONES[iconTone] || ICON_TONES.rose;

  return (
    <div
      id={`tile-${id}`}
      className={`vital-card-lift rounded-2xl border p-4 sm:p-5 space-y-3.5 ${surfaceCls} ${className}`.trim()}
    >
      {/* Top Row: Icon + Label + Tooltip + Range Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <span
              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${iconCls}`}
              aria-hidden="true"
            >
              <Icon size={18} />
            </span>
          )}
          <div className="flex items-center gap-1">
            <label htmlFor={id} className="text-sm font-semibold text-zinc-800 cursor-pointer whitespace-nowrap">
              {label} <span className="text-red-500">*</span>
            </label>
            {helperTooltip && (
              <div className="relative group inline-flex items-center">
                <button
                  type="button"
                  aria-label={`${label} clinical guidance: ${helperTooltip}`}
                  className="text-zinc-400 hover:text-zinc-700 focus:text-zinc-700 rounded-full p-0.5 cursor-help"
                >
                  <InfoCircleIcon size={14} />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-30 w-48 px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] leading-snug shadow-lg"
                >
                  {helperTooltip}
                </div>
              </div>
            )}
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-full bg-white/90 border border-zinc-200/80 text-[11px] font-mono font-medium text-zinc-600 shrink-0 shadow-2xs">
          {rangeBadge}
        </span>
      </div>

      {/* Large Bold Input + Suffix Unit Chip + Stepper Buttons */}
      {compact ? (
        <div className="space-y-2.5">
          <div className="gradient-focus-shell">
            <div className="bg-white rounded-[16.5px] flex items-center justify-between gap-2 px-3 py-1.5 min-h-[52px]">
              <input
                type="number"
                step={step < 1 ? '0.1' : '1'}
                inputMode={inputMode}
                id={id}
                name={name || id}
                min={min}
                max={max}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                required
                aria-describedby={`hint-${id}`}
                className="no-number-spinner w-full min-w-0 bg-transparent border-0 outline-none font-mono font-bold text-ink tracking-tight placeholder:italic placeholder:font-normal placeholder:text-zinc-400/80 placeholder:text-sm sm:placeholder:text-base text-[26px] sm:text-[28px] leading-none py-1"
              />
              <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-[10.5px] font-mono font-semibold text-zinc-500 shrink-0 select-none">
                {unit}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex-1 min-w-0">
              <RangeGauge
                value={value}
                scaleMin={scaleMin}
                scaleMax={scaleMax}
                normalMin={normalMin}
                normalMax={normalMax}
                status={status}
              />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label={`Decrease ${label}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  startHold(-1);
                }}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onPointerCancel={stopHold}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    applyStep(-1);
                  }
                }}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white hover:bg-gradient-to-br hover:from-[#FCE7F3] hover:to-[#E0EEFF] text-zinc-700 hover:text-[#1E1B4B] border border-zinc-200/80 flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
              >
                <MinusIcon size={15} />
              </button>
              <button
                type="button"
                aria-label={`Increase ${label}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  startHold(1);
                }}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onPointerCancel={stopHold}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    applyStep(1);
                  }
                }}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white hover:bg-gradient-to-br hover:from-[#FCE7F3] hover:to-[#E0EEFF] text-zinc-700 hover:text-[#1E1B4B] border border-zinc-200/80 flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
              >
                <PlusIcon size={15} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="gradient-focus-shell">
            <div className="bg-white rounded-[16.5px] flex items-center gap-1.5 p-1.5">
              <div className="flex-1 min-w-0 flex items-baseline gap-1.5 pl-2.5 pr-1">
                <input
                  type="number"
                  step={step < 1 ? '0.1' : '1'}
                  inputMode={inputMode}
                  id={id}
                  name={name || id}
                  min={min}
                  max={max}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  placeholder={placeholder}
                  required
                  aria-describedby={`hint-${id}`}
                  className="no-number-spinner w-full min-w-0 bg-transparent border-0 outline-none font-mono font-bold text-ink tracking-tight placeholder:italic placeholder:font-normal placeholder:text-zinc-400/80 placeholder:text-sm sm:placeholder:text-base text-[28px] sm:text-[32px] leading-none py-1"
                />
                <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 text-[10.5px] font-mono font-semibold text-zinc-500 shrink-0 select-none">
                  {unit}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={`Decrease ${label}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startHold(-1);
                  }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      applyStep(-1);
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-50 hover:bg-gradient-to-br hover:from-[#FCE7F3] hover:to-[#E0EEFF] text-zinc-700 hover:text-[#1E1B4B] border border-zinc-200/70 flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
                >
                  <MinusIcon size={15} />
                </button>

                <button
                  type="button"
                  aria-label={`Increase ${label}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startHold(1);
                  }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      applyStep(1);
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-50 hover:bg-gradient-to-br hover:from-[#FCE7F3] hover:to-[#E0EEFF] text-zinc-700 hover:text-[#1E1B4B] border border-zinc-200/70 flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
                >
                  <PlusIcon size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Animated Range Gauge */}
          <RangeGauge
            value={value}
            scaleMin={scaleMin}
            scaleMax={scaleMax}
            normalMin={normalMin}
            normalMax={normalMax}
            status={status}
          />
        </>
      )}

      {/* Footer: Live Status Chip & Accessible Feedback */}
      <div className="flex items-center justify-between gap-2 min-h-[26px]" aria-live="polite">
        <StatusChip status={status} label={statusLabel} size="xs" />
        <span id={`hint-${id}`} className="text-[11px] font-medium truncate" style={{ color: meta?.color || '#71717A' }}>
          {value === '' ? 'Awaiting reading' : meta?.shortNote || meta?.text}
        </span>
      </div>
    </div>
  );
}
