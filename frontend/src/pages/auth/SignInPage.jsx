import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PriorityBadge } from '../../components/PriorityBadge';
import { PasswordInput } from '../../components/PasswordInput';
import { AuthLayout } from './AuthLayout';
import { getCookie } from '../../utils/triage';

export function SignInPage() {
  useDocumentTitle('Sign In | Rural Health Tele-Triage');
  const { pageProps, syncFromProps, showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const nextUrlFromQuery = searchParams.get('next');
  const resetSuccess = searchParams.get('reset') === 'success';

  const [email, setEmail] = useState(pageProps?.email || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(
    pageProps?.rememberMe !== undefined ? Boolean(pageProps.rememberMe) : true
  );
  const [nextUrl] = useState(nextUrlFromQuery || pageProps?.nextUrl || '/doctor/');
  const [error, setError] = useState(pageProps?.error || '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resetSuccess || pageProps?.successToast) {
      showToast(
        pageProps?.successToast || 'Password updated successfully. Sign in with your new password.',
        'success'
      );
    }
  }, [resetSuccess, pageProps?.successToast, showToast]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append('email', email);
      fd.append('password', password);
      if (rememberMe) fd.append('remember_me', 'on');
      fd.append('next', nextUrl);

      const res = await fetch('/signin/', {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Sign in failed.');
        setSubmitting(false);
        return;
      }
      if (data.props) syncFromProps(data.props);
      navigate(data.redirectTo || '/doctor/', { replace: true });
    } catch {
      setError('Network error while signing in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6">
        <PriorityBadge variant="purple" className="mb-3">
          Clinic Staff Access
        </PriorityBadge>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Sign in to your clinic</h1>
        <p className="text-sm text-zinc-500 mt-1.5">
          Access your Nurse Station, Doctor Console, and live patient queue.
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
          <label htmlFor="id_login_email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Email Address
          </label>
          <input
            type="email"
            id="id_login_email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="doctor@ruralphc.org"
            required
            className="field-input"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="id_login_password" className="text-xs font-semibold text-zinc-700">
              Password
            </label>
            <Link to="/forgot-password/" className="text-xs font-medium text-lavender-hover hover:text-ink transition-colors">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="id_login_password"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Enter your password"
            required
          />
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs text-zinc-600 cursor-pointer select-none">
          <input
            type="checkbox"
            name="remember_me"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="w-4 h-4 rounded border-zinc-300 accent-[#EC4899]"
          />
          <span>Keep me signed in on this clinic terminal</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="btn-pill btn-pill--black btn-pill--lg w-full mt-2"
        >
          {submitting ? 'Signing In...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-zinc-500">
        New clinic?{' '}
        <Link to="/signup/" className="font-semibold text-ink hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
