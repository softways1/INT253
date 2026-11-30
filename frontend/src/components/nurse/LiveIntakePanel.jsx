import React from 'react';
import {
  ActivityWaveIcon,
  ArrowRightIcon,
  CheckIcon,
  ClipboardEmptyIllustration,
  HeartPulseIcon,
  ThermometerIcon,
} from './NurseIcons';
import { StatusChip } from './StatusChip';
import { WIZARD_STEPS } from './StepperHeader';

function CircularProgressRing({ completed, total = 5, size = 56 }) {
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0, completed / total));
  const offset = circumference * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="intakeRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F472B6" />
            <stop offset="55%" stopColor="#9F85F5" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#ECECF2"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#intakeRingGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 320ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold text-ink">
        {completed}/{total}
      </span>
    </div>
  );
}

const TILE_TONE_CLASSES = {
  awaiting: 'bg-zinc-50 border-zinc-200/80 text-zinc-700',
  normal: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
  low: 'bg-sky-50/80 border-sky-200 text-sky-900',
  high: 'bg-amber-50/80 border-amber-200 text-amber-900',
  critical: 'bg-red-50/85 border-red-200 text-red-900',
};

function worseStatus(a, b) {
  const rank = { critical: 4, high: 3, low: 2, normal: 1, awaiting: 0 };
  return (rank[a] || 0) >= (rank[b] || 0) ? a : b;
}

export function LiveIntakePanel({
  currentStep,
  patientName,
  heartRate,
  temperatureF,
  systolicBP,
  diastolicBP,
  hrMeta,
  tempMeta,
  sbpMeta,
  dbpMeta,
  filledCount,
  uploadedCount,
  liveSummaryStatus,
  onJumpToStep,
  onContinue,
  isStepOneValid,
}) {
  const hasAnyInput =
    filledCount > 0 ||
    uploadedCount > 0;

  const bpStatus = worseStatus(sbpMeta?.status || 'awaiting', dbpMeta?.status || 'awaiting');

  return (
    <>
      {/* Desktop Sticky Sidebar Panel */}
      <section className="surface-card p-6 space-y-5 lg:sticky lg:top-24" aria-label="Live Intake Check">
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-zinc-100">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Live Intake Check
            </span>
            <h3 id="summary-patient-name" className="font-heading text-lg font-bold text-ink truncate mt-0.5">
              {patientName.trim() || 'New Patient'}
            </h3>
          </div>
          <div aria-live="polite">
            <StatusChip status={liveSummaryStatus.chipStatus} label={liveSummaryStatus.label} />
          </div>
        </div>

        {/* Circular Progress Ring + Required Fields Readout */}
        <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-gradient-to-r from-[#FCE7F3]/50 via-[#F2EEFE]/60 to-[#E0EEFF]/50 border border-white/90">
          <CircularProgressRing completed={filledCount} total={5} size={54} />
          <div className="min-w-0 flex-1">
            <div id="summary-checklist" className="text-xs font-semibold text-ink">
              {filledCount} of 5 required fields completed
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
              {filledCount === 5
                ? 'Ready to proceed to symptoms & prescriptions.'
                : 'Name + 4 vital signs unlock the next step.'}
            </p>
          </div>
        </div>

        {/* Empty State Friendly Illustration OR Live Summary Vital Tiles */}
        {!hasAnyInput ? (
          <div className="py-5 px-4 rounded-2xl bg-zinc-50/80 border border-dashed border-zinc-200 text-center space-y-2">
            <ClipboardEmptyIllustration className="mx-auto" />
            <div className="text-xs font-semibold text-zinc-700">Awaiting patient vitals</div>
            <p className="text-[11px] text-zinc-500 max-w-[230px] mx-auto leading-relaxed">
              Enter readings on the left or tap <span className="font-semibold text-zinc-700">Fill Normal Vitals</span> to preview live triage status.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5" aria-live="polite">
            <div className={`p-3 rounded-2xl border transition-all duration-200 ${TILE_TONE_CLASSES[hrMeta?.status || 'awaiting']}`}>
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide opacity-75">
                <span>Pulse</span>
                <HeartPulseIcon size={14} />
              </div>
              <div id="summary-hr" className="font-mono text-sm font-bold mt-1.5 transition-all">
                {heartRate.trim() ? `${heartRate.trim()} bpm` : '-- bpm'}
              </div>
            </div>

            <div className={`p-3 rounded-2xl border transition-all duration-200 ${TILE_TONE_CLASSES[tempMeta?.status || 'awaiting']}`}>
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide opacity-75">
                <span>Temp</span>
                <ThermometerIcon size={14} />
              </div>
              <div id="summary-temp" className="font-mono text-sm font-bold mt-1.5 transition-all">
                {temperatureF.trim() ? `${temperatureF.trim()} °F` : '-- °F'}
              </div>
            </div>

            <div className={`p-3 rounded-2xl border transition-all duration-200 ${TILE_TONE_CLASSES[bpStatus]}`}>
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide opacity-75">
                <span>BP</span>
                <ActivityWaveIcon size={14} />
              </div>
              <div id="summary-bp" className="font-mono text-sm font-bold mt-1.5 transition-all">
                {systolicBP.trim() || diastolicBP.trim()
                  ? `${systolicBP.trim() || '--'}/${diastolicBP.trim() || '--'}`
                  : '--/--'}
              </div>
            </div>
          </div>
        )}

        {/* Step Progress Checklist */}
        <div className="space-y-1.5 pt-2 border-t border-zinc-100">
          {WIZARD_STEPS.map((s) => {
            const active = s.id === currentStep;
            const done = s.id < currentStep;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onJumpToStep(s.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs cursor-pointer transition-all text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#FCE7F3] to-[#E0EEFF] text-[#1E1B4B] font-semibold border border-blue-200/70'
                    : done
                    ? 'bg-zinc-50 hover:bg-zinc-100/80 text-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-600'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={`w-5 h-5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ${
                      done
                        ? 'bg-emerald-600 text-white'
                        : active
                        ? 'bg-[#1E1B4B] text-white'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {done ? <CheckIcon size={11} /> : s.id}
                  </span>
                  <span>{s.title}</span>
                </span>
                <span className="text-[11px] font-medium">
                  {active ? 'Current' : done ? 'Done' : 'Next'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-zinc-500 flex items-center justify-between pt-2 border-t border-zinc-100">
          <span>Attachments queued</span>
          <span id="summary-doc-count" className="font-mono font-semibold text-zinc-700">
            {uploadedCount} slip{uploadedCount === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      {/* Mobile / Tablet Sticky Bottom Summary Bar (< lg) */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-30 pointer-events-none">
        <div className="pointer-events-auto max-w-xl mx-auto surface-card px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-xl border border-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <CircularProgressRing completed={filledCount} total={5} size={40} />
            <div className="min-w-0">
              <div className="text-xs font-bold text-ink truncate">
                {patientName.trim() || 'New Patient'}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <StatusChip status={liveSummaryStatus.chipStatus} label={liveSummaryStatus.shortLabel || liveSummaryStatus.label} size="xs" />
                <span className="font-mono text-[10px] text-zinc-500 truncate">
                  {heartRate.trim() ? `${heartRate.trim()}bpm` : '--'} &bull;{' '}
                  {systolicBP.trim() || diastolicBP.trim()
                    ? `${systolicBP.trim() || '--'}/${diastolicBP.trim() || '--'}`
                    : '--/--'}
                </span>
              </div>
            </div>
          </div>

          {currentStep === 1 && (
            <button
              type="button"
              disabled={!isStepOneValid}
              onClick={onContinue}
              className="btn-pill btn-pill--black btn-continue-cta min-h-[40px] py-2 px-3.5 text-xs shrink-0"
            >
              <span>Next</span>
              <ArrowRightIcon size={14} className="cta-arrow" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
