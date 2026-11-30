import React from 'react';
import { Link } from 'react-router-dom';
import { BrandIcon } from '../../components/BrandIcon';

export function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-8 sm:py-12">
      {/* Minimal Top Logo */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <Link to="/" className="brand-mark">
          <BrandIcon />
          <span>RuralHealth</span>
        </Link>
        <Link to="/priority-rules/" className="text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors">
          Priority Rules
        </Link>
      </div>

      {/* Centered White Auth Card (28px radius) */}
      <main className="max-w-md w-full mx-auto my-8">
        <div className="surface-card surface-card--lg p-7 sm:p-9">{children}</div>
      </main>

      {/* Minimal Auth Footer */}
      <footer className="max-w-md w-full mx-auto text-center text-xs text-zinc-500">
        Rural Health Tele-Triage &bull; Clinic Staff Portal
      </footer>
    </div>
  );
}
