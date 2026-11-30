import React from 'react';
import { ActivityWaveIcon, InfoCircleIcon } from './NurseIcons';
import { StatusChip } from './StatusChip';
import { VitalCard } from './VitalCard';

const PRIORITY = { critical: 4, high: 3, low: 2, normal: 1, awaiting: 0 };

function combineBpStatus(sbpStatus, dbpStatus) {
  const rankS = PRIORITY[sbpStatus] ?? 0;
  const rankD = PRIORITY[dbpStatus] ?? 0;
  if (rankS === 0 && rankD === 0) return { status: 'awaiting', label: 'Awaiting' };
  const winner = rankS >= rankD ? sbpStatus : dbpStatus;
  const labelMap = {
    critical: 'Critical',
    high: 'High',
    low: 'Low',
    normal: 'Normal',
    awaiting: 'In Progress',
  };
  return { status: winner, label: labelMap[winner] || 'In Progress' };
}

const GROUP_BORDER = {
  awaiting: 'border-zinc-200/80 bg-white/60',
  normal: 'border-emerald-200/90 bg-emerald-50/20',
  low: 'border-sky-200/90 bg-sky-50/25',
  high: 'border-amber-200/90 bg-amber-50/25',
  critical: 'border-red-200/90 bg-red-50/25',
};

export function BloodPressureGroup({
  systolicBP,
  diastolicBP,
  onSystolicChange,
  onDiastolicChange,
  sbpMeta,
  dbpMeta,
}) {
  const combined = combineBpStatus(sbpMeta?.status, dbpMeta?.status);
  const hasAny = systolicBP.trim() !== '' || diastolicBP.trim() !== '';
  const readout = hasAny
    ? `${systolicBP.trim() || '--'}/${diastolicBP.trim() || '--'} mmHg`
    : '--/-- mmHg';

  return (
    <div
      className={`vital-card-lift rounded-2xl border p-4 sm:p-5 space-y-4 ${
        GROUP_BORDER[combined.status] || GROUP_BORDER.awaiting
      }`}
    >
      {/* Unified Blood Pressure Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200/60">
        <div className="flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-full border bg-[#F2EEFE] text-[#7C5CFC] border-[#DDD6FE] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <ActivityWaveIcon size={20} />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-ink">Blood Pressure</h3>
              <div className="relative group inline-flex items-center">
                <button
                  type="button"
                  aria-label="Blood pressure guidance: Normal resting adult reading is around 90-120 over 60-80 mmHg"
                  className="text-zinc-400 hover:text-zinc-700 focus:text-zinc-700 rounded-full p-0.5 cursor-help"
                >
                  <InfoCircleIcon size={14} />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-30 w-56 px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] leading-snug shadow-lg"
                >
                  Enter upper (systolic) and lower (diastolic) arterial pressure in mmHg.
                </div>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500">Upper / Lower arterial pressure</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap" aria-live="polite">
          <span
            id="bp-combined-readout"
            className="px-3 py-1 rounded-full bg-white border border-zinc-200/90 font-mono text-xs font-bold text-ink shadow-2xs"
          >
            {readout}
          </span>
          <StatusChip status={combined.status} label={combined.label} size="xs" />
        </div>
      </div>

      {/* Systolic / Diastolic Fields with "/" Separator */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
        <VitalCard
          id="systolicBP"
          name="systolicBP"
          label="Systolic BP"
          rangeBadge="90–120"
          unit="mmHg"
          placeholder="e.g. 120"
          value={systolicBP}
          onChange={onSystolicChange}
          step={1}
          min={40}
          max={300}
          baselineDefault={120}
          scaleMin={60}
          scaleMax={220}
          normalMin={90}
          normalMax={120}
          inputMode="numeric"
          meta={sbpMeta}
          helperTooltip="Upper reading when heart contracts (normal 90–120 mmHg)"
          compact
        />

        <div
          className="hidden xl:flex items-center justify-center px-0.5 select-none"
          aria-hidden="true"
        >
          <span className="font-mono text-3xl font-light text-zinc-300">/</span>
        </div>

        <VitalCard
          id="diastolicBP"
          name="diastolicBP"
          label="Diastolic BP"
          rangeBadge="60–80"
          unit="mmHg"
          placeholder="e.g. 80"
          value={diastolicBP}
          onChange={onDiastolicChange}
          step={1}
          min={30}
          max={180}
          baselineDefault={80}
          scaleMin={40}
          scaleMax={140}
          normalMin={60}
          normalMax={80}
          inputMode="numeric"
          meta={dbpMeta}
          helperTooltip="Lower reading between beats (normal 60–80 mmHg)"
          compact
        />
      </div>
    </div>
  );
}
