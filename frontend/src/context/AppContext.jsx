import React, { createContext, useCallback, useContext, useState } from 'react';
import { getCookie } from '../utils/triage';

const AppContext = createContext(null);

export function AppProvider({ initialProps, children }) {
  const [pageProps, setPageProps] = useState(() => initialProps || {});
  const [user, setUser] = useState(() => initialProps?.user || null);
  const [isAuthenticatedVerified, setIsAuthenticatedVerified] = useState(
    () => Boolean(initialProps?.isAuthenticatedVerified)
  );
  const [doctorStatus, setDoctorStatus] = useState(
    () => initialProps?.doctorStatus || { inClinic: true, reason: '', expectedReturn: '' }
  );
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', duration = 4500) => {
      if (!message) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    },
    []
  );

  const syncFromProps = useCallback((nextProps) => {
    if (!nextProps) return;
    setPageProps(nextProps);
    if ('user' in nextProps) setUser(nextProps.user || null);
    if ('isAuthenticatedVerified' in nextProps) {
      setIsAuthenticatedVerified(Boolean(nextProps.isAuthenticatedVerified));
    }
    if (nextProps.doctorStatus) {
      setDoctorStatus(nextProps.doctorStatus);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', {
        headers: { 'X-React-Client': '1' },
      });
      if (!res.ok) return null;
      const data = await res.json();
      setIsAuthenticatedVerified(Boolean(data.isAuthenticatedVerified));
      setUser(data.user || null);
      if (data.doctorStatus) setDoctorStatus(data.doctorStatus);
      return data;
    } catch {
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/logout/', {
        method: 'POST',
        headers: {
          'X-CSRFToken': getCookie('csrftoken'),
          'X-React-Client': '1',
        },
      });
    } catch {
      // Fallback handled below
    }
    setUser(null);
    setIsAuthenticatedVerified(false);
    setDoctorStatus({ inClinic: true, reason: '', expectedReturn: '' });
  }, []);

  return (
    <AppContext.Provider
      value={{
        pageProps,
        setPageProps,
        syncFromProps,
        user,
        setUser,
        isAuthenticatedVerified,
        setIsAuthenticatedVerified,
        doctorStatus,
        setDoctorStatus,
        toasts,
        showToast,
        removeToast,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
