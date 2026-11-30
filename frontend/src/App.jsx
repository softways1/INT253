import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { CanvasShell } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { PriorityRulesPage } from './pages/PriorityRulesPage';
import { PublicQueuePage } from './pages/PublicQueuePage';
import { NurseStationPage } from './pages/NurseStationPage';
import { DoctorConsolePage } from './pages/DoctorConsolePage';
import { SignInPage } from './pages/auth/SignInPage';
import { SignUpPage } from './pages/auth/SignUpPage';
import { VerifyOtpPage } from './pages/auth/VerifyOtpPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { ErrorPage } from './pages/ErrorPage';

function RequireStaffAuth({ children }) {
  const { isAuthenticatedVerified } = useApp();
  const location = useLocation();
  if (!isAuthenticatedVerified) {
    return <Navigate to={`/signin/?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return children;
}

function GuestOnlyAuth({ children }) {
  const { isAuthenticatedVerified } = useApp();
  if (isAuthenticatedVerified) {
    return <Navigate to="/doctor/" replace />;
  }
  return children;
}

function AppRoutes() {
  const { pageProps } = useApp();

  if (pageProps?.page === 'error_500') {
    return <ErrorPage code={500} />;
  }
  if (pageProps?.page === 'error_404') {
    return <ErrorPage code={404} />;
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/priority-rules/" element={<PriorityRulesPage />} />
      <Route path="/priority-rules" element={<PriorityRulesPage />} />
      <Route
        path="/public/"
        element={
          <RequireStaffAuth>
            <PublicQueuePage />
          </RequireStaffAuth>
        }
      />
      <Route path="/public/:token/" element={<PublicQueuePage />} />
      <Route path="/public/:token" element={<PublicQueuePage />} />
      <Route
        path="/nurse/"
        element={
          <RequireStaffAuth>
            <NurseStationPage />
          </RequireStaffAuth>
        }
      />
      <Route
        path="/doctor/"
        element={
          <RequireStaffAuth>
            <DoctorConsolePage />
          </RequireStaffAuth>
        }
      />
      <Route
        path="/signin/"
        element={
          <GuestOnlyAuth>
            <SignInPage />
          </GuestOnlyAuth>
        }
      />
      <Route
        path="/signup/"
        element={
          <GuestOnlyAuth>
            <SignUpPage />
          </GuestOnlyAuth>
        }
      />
      <Route path="/verify-otp/" element={<VerifyOtpPage defaultPurpose="signup" />} />
      <Route path="/forgot-password/" element={<ForgotPasswordPage />} />
      <Route path="/reset-otp/" element={<VerifyOtpPage defaultPurpose="reset" />} />
      <Route path="/reset-password/" element={<ResetPasswordPage />} />
      <Route path="*" element={<ErrorPage code={404} />} />
    </Routes>
  );
}

export function App({ initialProps }) {
  return (
    <AppProvider initialProps={initialProps}>
      <BrowserRouter>
        <CanvasShell>
          <AppRoutes />
        </CanvasShell>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
