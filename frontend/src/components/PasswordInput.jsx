import React, { useState } from 'react';
import { evaluatePasswordStrength } from '../utils/triage';

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = false,
  hasError = false,
  toggleAriaLabel = 'Show password',
  hideAriaLabel = 'Hide password',
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? 'text' : 'password'}
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        className={`field-input pr-11 ${hasError ? 'field-input--error' : ''}`.trim()}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? hideAriaLabel : toggleAriaLabel}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 p-1 rounded-lg cursor-pointer"
      >
        {!visible ? (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
            <line x1="2" x2="22" y1="2" y2="22" />
          </svg>
        )}
      </button>
    </div>
  );
}

export function PasswordStrengthMeter({ password }) {
  const score = password ? evaluatePasswordStrength(password) : 0;
  const colors = ['#E4E4E7', '#EF4444', '#F59E0B', '#9F85F5', '#10B981'];
  const labels = [
    'Enter at least 8 characters',
    'Weak password',
    'Fair password',
    'Good password',
    'Strong password',
  ];

  return (
    <div className="mt-2.5 space-y-1.5">
      <div className="strength-bars">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className="strength-bar"
            style={{ backgroundColor: idx < score ? colors[score] : '#EAEAEF' }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span
          className="font-medium"
          style={{ color: score === 0 ? '#71717A' : colors[score] }}
        >
          {labels[score]}
        </span>
      </div>
    </div>
  );
}
