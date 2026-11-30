import React from 'react';
import { CheckIcon, FileScanIcon, StethoscopeIcon, UserHeartIcon } from './NurseIcons';

export const WIZARD_STEPS = [
  { id: 1, title: 'Patient & Vitals', shortTitle: 'Patient & Vitals', Icon: UserHeartIcon },
  { id: 2, title: 'Complaints & Symptoms', shortTitle: 'Symptoms', Icon: StethoscopeIcon },
  { id: 3, title: 'Medical Slips (OCR)', shortTitle: 'OCR Slips', Icon: FileScanIcon },
];

export function StepperHeader({ currentStep, onJumpToStep }) {
  const progressPct = ((currentStep - 1) / (WIZARD_STEPS.length - 1)) * 100;

  return (
    <div id="nurse-wizard-stepper" className="py-1" role="tablist" aria-label="Nurse Intake Steps">
      <div className="relative flex items-start justify-between">
        {/* Background track connecting node centers */}
        <div
          className="absolute top-[22px] left-[22px] right-[22px] h-[3px] rounded-full bg-zinc-200/90"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#F472B6] via-[#9F85F5] to-[#60A5FA] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {WIZARD_STEPS.map((step) => {
          const isActive = step.id === currentStep;
          const isDone = step.id < currentStep;
          const { Icon } = step;

          return (
            <button
              key={step.id}
              type="button"
              id={`wizard-step-tab-${step.id}`}
              role="tab"
              aria-selected={isActive}
              onClick={() => onJumpToStep(step.id)}
              className="relative z-10 flex flex-col items-center gap-2 group cursor-pointer focus:outline-none min-w-[78px] sm:min-w-[116px]"
            >
              <span className="relative flex items-center justify-center">
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center border-2 transition-all duration-200 ${
                    isActive
                      ? 'stepper-pulse-ring bg-gradient-to-br from-[#F9B4DA] via-[#E9D5FF] to-[#BFDBFE] text-[#1E1B4B] border-white scale-105'
                      : isDone
                      ? 'bg-gradient-to-br from-[#F472B6] to-[#60A5FA] text-white border-white shadow-sm group-hover:scale-105'
                      : 'bg-white text-zinc-400 border-zinc-200 group-hover:border-zinc-300 group-hover:text-zinc-600'
                  }`}
                >
                  {isDone ? <CheckIcon size={18} /> : <Icon size={19} />}
                </span>
                <span
                  className={`absolute -top-1 -right-1 w-5 h-5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center border ${
                    isActive
                      ? 'bg-[#1E1B4B] text-white border-white'
                      : isDone
                      ? 'bg-emerald-600 text-white border-white'
                      : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                  }`}
                >
                  {step.id}
                </span>
              </span>

              <span
                className={`text-[11px] sm:text-xs text-center leading-tight transition-colors ${
                  isActive
                    ? 'font-bold text-[#1E1B4B]'
                    : isDone
                    ? 'font-semibold text-zinc-700'
                    : 'font-medium text-zinc-400'
                }`}
              >
                <span className="hidden sm:inline">{step.title}</span>
                <span className="sm:hidden">{step.shortTitle}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
