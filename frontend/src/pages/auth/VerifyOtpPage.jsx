import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PriorityBadge } from '../../components/PriorityBadge';
import { AuthLayout } from './AuthLayout';
import { getCookie } from '../../utils/triage';

export function VerifyOtpPage({ defaultPurpose = 'signup' }) {
  const { pageProps, syncFromProps, showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [otpMeta, setOtpMeta] = useState(() => ({
    purpose: pageProps?.purpose || defaultPurpose,
    pageTitle:
      pageProps?.pageTitle ||
      (defaultPurpose === 'reset' ? 'Enter reset code' : 'Verify your email'),
    subtitle: pageProps?.subtitle || 'Enter the 6-digit verification code sent to your clinic email.',
    formAction:
      pageProps?.formAction || (defaultPurpose === 'reset' ? '/reset-otp/' : '/verify-otp/'),
    resendUrl:
      pageProps?.resendUrl ||
      (defaultPurpose === 'reset' ? '/reset-otp/resend/' : '/verify-otp/resend/'),
    backUrl:
      pageProps?.backUrl || (defaultPurpose === 'reset' ? '/forgot-password/' : '/signin/'),
    backLabel:
      pageProps?.backLabel || (defaultPurpose === 'reset' ? 'Use a different email' : 'Back to Sign In'),
    attemptsLeft: pageProps?.attemptsLeft ?? 5,
    isConsoleDev: Boolean(pageProps?.isConsoleDev),
    devOtpCode: pageProps?.devOtpCode || '',
    error: pageProps?.error || '',
    sentNotice: Boolean(pageProps?.sentNotice),
  }));

  useDocumentTitle(`${otpMeta.pageTitle} | Rural Health Tele-Triage`);

  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [expiresIn, setExpiresIn] = useState(Number(pageProps?.expiresIn ?? 300));
  const [cooldown, setCooldown] = useState(Number(pageProps?.cooldown ?? 0));
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    const endpoint = defaultPurpose === 'reset' ? '/reset-otp/' : '/verify-otp/';
    if (pageProps?.purpose === defaultPurpose && pageProps?.subtitle) {
      return;
    }
    fetch(endpoint, { headers: { 'X-React-Client': '1' } })
      .then((r) => r.json())
      .then((data) => {
        if (data.redirectTo) {
          navigate(data.redirectTo, { replace: true });
          return;
        }
        if (data.props) {
          syncFromProps(data.props);
          setOtpMeta({
            purpose: data.props.purpose || defaultPurpose,
            pageTitle: data.props.pageTitle || otpMeta.pageTitle,
            subtitle: data.props.subtitle || otpMeta.subtitle,
            formAction: data.props.formAction || endpoint,
            resendUrl: data.props.resendUrl || `${endpoint}resend/`,
            backUrl: data.props.backUrl || otpMeta.backUrl,
            backLabel: data.props.backLabel || otpMeta.backLabel,
            attemptsLeft: data.props.attemptsLeft ?? 5,
            isConsoleDev: Boolean(data.props.isConsoleDev),
            devOtpCode: data.props.devOtpCode || '',
            error: data.props.error || '',
            sentNotice: Boolean(data.props.sentNotice),
          });
          setExpiresIn(Number(data.props.expiresIn ?? 300));
          setCooldown(Number(data.props.cooldown ?? 0));
        }
      })
      .catch(() => {});
  }, [defaultPurpose]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (otpMeta.sentNotice || params.get('sent') === '1') {
      showToast('A 6-digit verification code was sent to your email.', 'success');
    }
  }, [otpMeta.sentNotice, location.search, showToast]);

  useEffect(() => {
    const timer = setInterval(() => {
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  function handleDigitChange(idx, rawVal) {
    const cleaned = rawVal.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const next = [...digits];
      cleaned
        .slice(0, 6)
        .split('')
        .forEach((ch, offset) => {
          if (idx + offset < 6) next[idx + offset] = ch;
        });
      setDigits(next);
      inputRefs.current[Math.min(5, idx + cleaned.length)]?.focus();
    } else {
      const next = [...digits];
      next[idx] = cleaned;
      setDigits(next);
      if (cleaned && idx < 5) inputRefs.current[idx + 1]?.focus();
    }
  }

  function handleDigitKeyDown(idx, e) {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && idx < 5) {
      e.preventDefault();
      inputRefs.current[idx + 1]?.focus();
    }
  }

  function handlePaste(e) {
    const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted
      .slice(0, 6)
      .split('')
      .forEach((ch, i) => {
        next[i] = ch;
      });
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const combined = digits.join('');
    if (combined.length !== 6) {
      showToast('Please enter all 6 digits of your code.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('otp_code', combined);
      const res = await fetch(otpMeta.formAction, {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.props) {
          setOtpMeta((prev) => ({
            ...prev,
            error: data.props.error || data.error || 'Verification failed.',
            attemptsLeft: data.props.attemptsLeft ?? prev.attemptsLeft,
          }));
        } else {
          setOtpMeta((prev) => ({ ...prev, error: data.error || 'Verification failed.' }));
        }
        setSubmitting(false);
        return;
      }
      if (data.props) syncFromProps(data.props);
      navigate(data.redirectTo || '/doctor/', { replace: true });
    } catch {
      setOtpMeta((prev) => ({ ...prev, error: 'Network error while verifying code.' }));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    try {
      const res = await fetch(otpMeta.resendUrl, {
        method: 'POST',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.cooldown) setCooldown(data.cooldown);
        showToast(data.error || 'Could not resend code.', 'error');
        return;
      }
      setExpiresIn(data.expiresIn || 300);
      setCooldown(data.cooldown || 60);
      if (data.devOtp && otpMeta.purpose === 'signup') {
        setOtpMeta((prev) => ({ ...prev, devOtpCode: data.devOtp, error: '' }));
      } else {
        setOtpMeta((prev) => ({ ...prev, error: '' }));
      }
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
      showToast(data.message || 'Verification code resent.', 'success');
    } catch {
      showToast('Network error while resending code.', 'error');
    } finally {
      setResending(false);
    }
  }

  const expiryText =
    expiresIn > 0
      ? `${String(Math.floor(expiresIn / 60)).padStart(2, '0')}:${String(expiresIn % 60).padStart(2, '0')}`
      : 'Expired';

  return (
    <AuthLayout>
      <div className="mb-6">
        <PriorityBadge variant="purple" className="mb-3">
          One-Time Verification
        </PriorityBadge>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{otpMeta.pageTitle}</h1>
        <p className="text-sm text-zinc-500 mt-1.5">{otpMeta.subtitle}</p>
      </div>

      {otpMeta.error && (
        <div
          className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-800"
          role="alert"
        >
          {otpMeta.error}
        </div>
      )}

      {otpMeta.isConsoleDev && (
        <div className="mb-5 p-3.5 rounded-2xl bg-lavender-soft border border-lavender/40 text-xs text-zinc-700 leading-relaxed">
          <div className="font-semibold text-ink">Development Email Mode</div>
          <p className="mt-0.5">
            SMTP is not configured in <code className="font-mono">.env</code>, so emails are printed to the server terminal instead of your inbox.{' '}
            {otpMeta.devOtpCode && otpMeta.purpose === 'signup' ? (
              <>
                Your signup code is{' '}
                <strong id="dev-otp-code" className="font-mono text-ink tracking-wider">
                  {otpMeta.devOtpCode}
                </strong>
                .
              </>
            ) : (
              'Check the server terminal for the 6-digit code.'
            )}
          </p>
        </div>
      )}

      <form id="otp-form" onSubmit={handleSubmit} className="space-y-5">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="otp-digit-0" className="text-xs font-semibold text-zinc-700">
              6-Digit Code
            </label>
            <span
              id="otp-expiry-timer"
              className="text-xs font-mono font-semibold"
              style={{ color: expiresIn <= 30 ? '#B91C1C' : '#52525B' }}
            >
              {expiryText}
            </span>
          </div>

          <div className="otp-grid" role="group" aria-label="6-digit verification code">
            {digits.map((val, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                id={`otp-digit-${idx}`}
                name={`digit_${idx}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                autoComplete={idx === 0 ? 'one-time-code' : undefined}
                value={val}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                onPaste={handlePaste}
                className="otp-box"
                aria-label={`Digit ${idx + 1}`}
                required
              />
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500">
            <span>Paste full 6-digit code directly</span>
            <span>
              Attempts left: <strong className="text-ink">{otpMeta.attemptsLeft}/5</strong>
            </span>
          </div>
        </div>

        <button
          type="submit"
          id="verify-otp-submit"
          disabled={submitting}
          className="btn-pill btn-pill--black btn-pill--lg w-full"
        >
          {submitting ? 'Verifying...' : 'Verify Code'}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-zinc-100 flex items-center justify-between gap-3 text-xs">
        <button
          type="button"
          id="resend-otp-btn"
          disabled={cooldown > 0 || resending}
          onClick={handleResend}
          className="btn-pill btn-pill--ghost text-xs py-1.5 px-3.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
        </button>
        <Link to={otpMeta.backUrl} className="font-medium text-zinc-500 hover:text-ink transition-colors">
          {otpMeta.backLabel}
        </Link>
      </div>
    </AuthLayout>
  );
}
