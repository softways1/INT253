import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PriorityBadge } from '../../components/PriorityBadge';
import { PasswordInput, PasswordStrengthMeter } from '../../components/PasswordInput';
import { AuthLayout } from './AuthLayout';
import { getCookie } from '../../utils/triage';

export function ResetPasswordPage() {
  useDocumentTitle('Reset Password | Rural Health Tele-Triage');
  const { pageProps, syncFromProps } = useApp();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState(pageProps?.errors || {});
  const [submitting, setSubmitting] = useState(false);

  const maskedEmail = pageProps?.maskedEmail || 'your clinic account';

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors({});
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append('new_password', newPassword);
      fd.append('confirm_password', confirmPassword);
      const res = await fetch('/reset-password/', {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.redirectTo) {
          navigate(data.redirectTo, { replace: true });
          return;
        }
        setErrors(data.errors || { new_password: data.error || 'Could not update password.' });
        setSubmitting(false);
        return;
      }
      if (data.props) syncFromProps(data.props);
      navigate(data.redirectTo || '/signin/?reset=success', { replace: true });
    } catch {
      setErrors({ new_password: 'Network error while updating password.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6">
        <PriorityBadge variant="purple" className="mb-3">
          Set New Password
        </PriorityBadge>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Create a new password</h1>
        <p className="text-sm text-zinc-500 mt-1.5">
          Choose a strong password for <strong className="text-ink">{maskedEmail}</strong>.
        </p>
      </div>

      <form id="reset-password-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="id_new_password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            New Password
          </label>
          <PasswordInput
            id="id_new_password"
            name="new_password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            required
            hasError={Boolean(errors.new_password)}
          />
          <PasswordStrengthMeter password={newPassword} />
          {errors.new_password && <p className="mt-1.5 text-xs text-red-600">{errors.new_password}</p>}
        </div>

        <div>
          <label htmlFor="id_confirm_new_password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Confirm New Password
          </label>
          <PasswordInput
            id="id_confirm_new_password"
            name="confirm_password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            required
            hasError={Boolean(errors.confirm_password)}
            toggleAriaLabel="Show confirm password"
            hideAriaLabel="Hide confirm password"
          />
          {errors.confirm_password && (
            <p className="mt-1.5 text-xs text-red-600">{errors.confirm_password}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-pill btn-pill--black btn-pill--lg w-full mt-2"
        >
          {submitting ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </AuthLayout>
  );
}
