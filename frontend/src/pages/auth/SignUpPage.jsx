import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PriorityBadge } from '../../components/PriorityBadge';
import { PasswordInput, PasswordStrengthMeter } from '../../components/PasswordInput';
import { AuthLayout } from './AuthLayout';
import { getCookie } from '../../utils/triage';

export function SignUpPage() {
  useDocumentTitle('Create Clinic Account | Rural Health Tele-Triage');
  const { pageProps, syncFromProps } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState(pageProps?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState(pageProps?.errors || {});
  const [submitting, setSubmitting] = useState(false);

  const confirmMismatch = Boolean(confirmPassword && password !== confirmPassword);

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = {};
    if (!email.trim() || !email.includes('@')) {
      nextErrors.email = 'Please enter a valid clinic email address.';
    }
    if (confirmPassword && password !== confirmPassword) {
      nextErrors.confirm_password = 'Passwords do not match.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('email', email);
      fd.append('password', password);
      fd.append('confirm_password', confirmPassword);

      const res = await fetch('/signup/', {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrors(data.errors || { general: data.error || 'Could not create account.' });
        setSubmitting(false);
        return;
      }
      if (data.props) syncFromProps(data.props);
      navigate(data.redirectTo || '/verify-otp/?sent=1', { replace: true });
    } catch {
      setErrors({ general: 'Network error while creating clinic account.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6">
        <PriorityBadge variant="purple" className="mb-3">
          Hospital Registration
        </PriorityBadge>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Create your clinic account</h1>
        <p className="text-sm text-zinc-500 mt-1.5">
          Set up your isolated priority queue and waiting-room display in under two minutes.
        </p>
      </div>

      {errors.general && (
        <div
          className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-800"
          role="alert"
        >
          {errors.general}
        </div>
      )}

      <form id="signup-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="id_email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Clinic Email Address
          </label>
          <input
            type="email"
            id="id_email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="doctor@ruralphc.org"
            required
            className={`field-input ${errors.email ? 'field-input--error' : ''}`.trim()}
          />
          {errors.email && (
            <p id="email-inline-error" className="mt-1.5 text-xs text-red-600">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="id_password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Password
          </label>
          <PasswordInput
            id="id_password"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            required
            hasError={Boolean(errors.password)}
          />
          <PasswordStrengthMeter password={password} />
          {errors.password && <p className="mt-1.5 text-xs text-red-600">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="id_confirm_password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Confirm Password
          </label>
          <PasswordInput
            id="id_confirm_password"
            name="confirm_password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            required
            hasError={Boolean(errors.confirm_password || confirmMismatch)}
            toggleAriaLabel="Show confirm password"
            hideAriaLabel="Hide confirm password"
          />
          {(confirmMismatch || errors.confirm_password) && (
            <p id="confirm-inline-error" className="mt-1.5 text-xs text-red-600">
              {confirmMismatch ? 'Passwords do not match.' : errors.confirm_password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-pill btn-pill--black btn-pill--lg w-full mt-2"
        >
          {submitting ? 'Creating Account...' : 'Create Clinic Account'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-zinc-500">
        Already registered?{' '}
        <Link to="/signin/" className="font-semibold text-ink hover:underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
