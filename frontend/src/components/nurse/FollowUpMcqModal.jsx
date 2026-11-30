import React, { useEffect } from 'react';
import { ArrowRightIcon, CheckIcon, FileScanIcon, SparklesIcon } from './NurseIcons';

export function FollowUpMcqModal({
  open,
  patientName,
  clinicalSummary,
  questionEngine,
  ocrTranscript,
  questions = [],
  answers = {},
  submitting = false,
  onSelectAnswer,
  onEditIntake,
  onSkipSubmit,
  onConfirmSubmit,
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) {
        onEditIntake();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onEditIntake]);

  if (!open) return null;

  const answeredCount = questions.filter((q) => Boolean((answers[q.id] || '').trim())).length;

  return (
    <div
      id="followup-mcq-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="followup-mcq-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/45 backdrop-blur-xs"
    >
      <div className="surface-card max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-zinc-100 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2EEFE] text-[#5B21B6] border border-[#DDD6FE] text-[11px] font-semibold">
              <SparklesIcon size={13} />
              <span>{questionEngine || 'Google Gemini LLM'}</span>
            </span>
            <span className="text-xs font-mono font-semibold text-zinc-500">
              {answeredCount} of {questions.length} answered
            </span>
          </div>

          <h3 id="followup-mcq-title" className="font-heading text-xl font-bold text-ink">
            Quick Clinical Follow-Up for {patientName || 'Patient'}
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
            {clinicalSummary ||
              'Answer these quick multiple-choice questions so the triage AI can predict clinical acuity more accurately.'}
          </p>
        </div>

        {/* Body: OCR Preview + MCQ Cards */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {ocrTranscript && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#FCE7F3]/50 to-[#E0EEFF]/50 border border-blue-200/70 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1E1B4B]">
                <FileScanIcon size={14} />
                <span>Extracted From Uploaded Prescription / Report</span>
              </div>
              <p className="font-mono text-xs text-zinc-700 whitespace-pre-wrap max-h-24 overflow-y-auto leading-relaxed">
                {ocrTranscript}
              </p>
            </div>
          )}

          {questions.map((q, qIdx) => {
            const selected = answers[q.id] || '';
            return (
              <div
                key={q.id}
                id={`mcq-question-${qIdx + 1}`}
                className="p-4 rounded-2xl bg-zinc-50/90 border border-zinc-200/80 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F472B6] to-[#60A5FA] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {qIdx + 1}
                  </span>
                  <p className="text-sm font-semibold text-ink leading-snug">{q.question}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-0 sm:pl-8">
                  {(q.options || []).map((opt, optIdx) => {
                    const isSelected = selected === opt;
                    return (
                      <button
                        key={`${q.id}-${optIdx}`}
                        type="button"
                        onClick={() => onSelectAnswer(q.id, opt)}
                        aria-pressed={isSelected}
                        className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs text-left flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                          isSelected
                            ? 'pill-glow-active bg-gradient-to-r from-[#F9B4DA] to-[#BFDBFE] text-[#1E1B4B] font-semibold'
                            : 'bg-white hover:bg-gradient-to-r hover:from-[#FCE7F3] hover:to-[#E0EEFF] text-zinc-700 hover:text-[#1E1B4B] border-zinc-200/90 font-medium'
                        }`}
                      >
                        <span className="leading-snug">{opt}</span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-white text-[#1E1B4B] flex items-center justify-center shrink-0 shadow-2xs">
                            <CheckIcon size={12} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="p-5 sm:px-6 border-t border-zinc-100 bg-white/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="mcq-edit-intake-btn"
              onClick={onEditIntake}
              disabled={submitting}
              className="btn-pill btn-pill--ghost text-xs min-h-[44px] py-2 px-4"
            >
              &larr; Edit Intake
            </button>
            <button
              type="button"
              id="mcq-skip-submit-btn"
              onClick={onSkipSubmit}
              disabled={submitting}
              className="btn-pill btn-pill--ghost text-xs min-h-[44px] py-2 px-4"
            >
              Skip &amp; Submit Now
            </button>
          </div>

          <button
            type="button"
            id="mcq-confirm-submit-btn"
            onClick={onConfirmSubmit}
            disabled={submitting}
            className="btn-pill btn-pill--black btn-continue-cta min-h-[46px] py-2.5 px-6 text-sm flex-1 sm:flex-initial justify-center"
          >
            <span>{submitting ? 'Predicting Final Priority...' : 'Predict & Queue Patient'}</span>
            {!submitting && <ArrowRightIcon size={16} className="cta-arrow" />}
          </button>
        </div>
      </div>
    </div>
  );
}
