import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PriorityBadge } from '../../components/PriorityBadge';
import { AuthLayout } from './AuthLayout';
import { getCookie } from '../../utils/triage';

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password | Rural Health Tele-Triage');
  const { pageProps, syncFromProps } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState(pageProps?.email || '');
  const [error, setError] = useState(pageProps?.error || '');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append('email', email);
      const res = await fetch('/forgot-password/', {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not send reset code.');
        setSubmitting(false);
        return;
      }
      if (data.props) syncFromProps(data.props);
      navigate(data.redirectTo || '/reset-otp/?sent=1', { replace: true });
    } catch {
      setError('Network error while sending reset code.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6">
        <PriorityBadge variant="purple" className="mb-3">
          Password Recovery
        </PriorityBadge>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Forgot your password?</h1>
        <p className="text-sm text-zinc-500 mt-1.5">
          Enter your clinic email address and we will send a 6-digit verification code if an account exists.
        </p>
      </div>

      {error && (
        <div
          className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-800"
          role="alert"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="id_reset_email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Clinic Email Address
          </label>
          <input
            type="email"
            id="id_reset_email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="doctor@ruralphc.org"
            required
            className="field-input"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-pill btn-pill--black btn-pill--lg w-full"
        >
          {submitting ? 'Sending...' : 'Send Reset Code'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-zinc-500">
        Remembered your password?{' '}
        <Link to="/signin/" className="font-semibold text-ink hover:underline">
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
