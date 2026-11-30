import React, { useEffect, useState } from 'react';

const QUICK_AWAY_REASONS = [
  'Emergency Ward / ICU Rounds',
  'Minor OT / Procedure',
  'Meal / Lunch Break',
  'Reviewing Diagnostic Reports',
  'Briefly Stepped Out of Room',
];

export function StepAwayModal({ open, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  const [expectedReturn, setExpectedReturn] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setExpectedReturn('');
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      id="away-modal"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="away-modal-title"
    >
      <div className="surface-card surface-card--lg max-w-lg w-full p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
          <div>
            <h2 id="away-modal-title" className="text-lg font-bold text-ink">
              Step Away From Clinic
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Select a reason shown on the waiting-room board.
            </p>
          </div>
          <button
            type="button"
            id="close-away-modal-btn"
            aria-label="Close modal"
            onClick={onClose}
            className="text-zinc-400 hover:text-ink text-xl px-2 cursor-pointer"
          >
            &times;
          </button>
        </div>

        <div>
          <div className="text-xs font-semibold text-zinc-700 mb-2">Quick Select Reason</div>
          <div id="quick-away-reasons" className="flex flex-wrap gap-2">
            {QUICK_AWAY_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-[#E0EEFF] hover:bg-gradient-to-r hover:from-[#FBCFE8] hover:to-[#DBEAFE] text-[#1E3A8A] hover:text-[#1E1B4B] border border-blue-200/70 cursor-pointer transition-colors"
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="customAwayReason" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Reason
          </label>
          <input
            type="text"
            id="customAwayReason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Emergency Ward Rounds"
            className="field-input text-xs"
          />
        </div>

        <div>
          <label htmlFor="expectedReturnInput" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Expected Return Time (Optional)
          </label>
          <input
            type="text"
            id="expectedReturnInput"
            value={expectedReturn}
            onChange={(e) => setExpectedReturn(e.target.value)}
            placeholder="e.g., 15 minutes, 02:30 PM"
            className="field-input text-xs"
          />
        </div>

        <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2.5">
          <button type="button" id="cancel-away-modal-btn" onClick={onClose} className="btn-pill btn-pill--ghost text-xs">
            Cancel
          </button>
          <button
            type="button"
            id="confirm-away-btn"
            onClick={() => onConfirm(reason, expectedReturn)}
            className="btn-pill btn-pill--black text-xs"
          >
            Set Away Status
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, description, onCancel, onConfirm }) {
  if (!open) return null;

  return (
    <div
      id="confirm-modal"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="surface-card surface-card--lg max-w-md w-full p-6 sm:p-7 space-y-4">
        <h2 id="confirm-modal-title" className="text-lg font-bold text-ink">
          {title}
        </h2>
        <p id="confirm-modal-desc" className="text-sm text-zinc-600 leading-relaxed">
          {description}
        </p>
        <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2.5">
          <button type="button" id="confirm-modal-cancel" onClick={onCancel} className="btn-pill btn-pill--ghost text-xs">
            Cancel
          </button>
          <button type="button" id="confirm-modal-ok" onClick={onConfirm} className="btn-pill btn-pill--black text-xs">
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

export function ZoomModal({ src, onClose }) {
  if (!src) return null;

  return (
    <div
      id="zoom-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Prescription inspection"
      onClick={(e) => {
        if (e.target.id === 'zoom-modal') onClose();
      }}
    >
      <div className="surface-card surface-card--lg max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-zinc-100 flex items-center justify-between">
          <span className="font-heading font-bold text-sm text-ink">Original Prescription Slip</span>
          <button
            type="button"
            id="close-zoom-modal-btn"
            aria-label="Close image preview"
            onClick={onClose}
            className="text-zinc-500 hover:text-ink text-xl px-2 cursor-pointer"
          >
            &times;
          </button>
        </div>
        <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-zinc-50">
          <img
            id="zoomed-image-el"
            src={src}
            alt="Original Prescription Full View"
            className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}
