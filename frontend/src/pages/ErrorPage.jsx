import React from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { PriorityBadge } from '../components/PriorityBadge';

export function ErrorPage({ code = 404 }) {
  const is500 = Number(code) === 500;
  useDocumentTitle(is500 ? 'Server Error | Rural Health Tele-Triage' : 'Page Not Found | Rural Health Tele-Triage');

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="surface-card surface-card--lg max-w-md w-full p-8 sm:p-10 text-center">
        {is500 ? (
          <>
            <PriorityBadge variant="p1" className="mb-4">Error 500</PriorityBadge>
            <h1 className="text-3xl font-bold tracking-tight text-ink">Something went wrong</h1>
            <p className="text-sm text-zinc-600 mt-3 leading-relaxed">
              We encountered an unexpected server issue. Please refresh the page or return to the clinic home.
            </p>
            <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
              <Link to="/" className="btn-pill btn-pill--black">Return Home</Link>
            </div>
          </>
        ) : (
          <>
            <PriorityBadge variant="purple" className="mb-4">Error 404</PriorityBadge>
            <h1 className="text-3xl font-bold tracking-tight text-ink">Page not found</h1>
            <p className="text-sm text-zinc-600 mt-3 leading-relaxed">
              The clinic page or waiting-room link you opened does not exist or may have changed.
            </p>
            <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
              <Link to="/" className="btn-pill btn-pill--black">Go to Home</Link>
              <Link to="/priority-rules/" className="btn-pill btn-pill--ghost">Priority Rules</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
