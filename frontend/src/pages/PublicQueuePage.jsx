import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useTriageSocket } from '../hooks/useTriageSocket';
import { AppNavbar, TvNavbar } from '../components/Navbar';
import { PriorityBadge } from '../components/PriorityBadge';
import { QueueSkeletonList } from '../components/Skeleton';
import { badgeMeta, formatWaitTime, sortQueue } from '../utils/triage';

export function PublicQueuePage() {
  useDocumentTitle('Public Waiting Room Board | Rural Health Tele-Triage');
  const { token: routeToken } = useParams();
  const { pageProps, user, doctorStatus: globalDocStatus, setDoctorStatus: setGlobalDocStatus, showToast } = useApp();

  const isTvMode = Boolean(routeToken || pageProps?.isTvMode);
  const publicToken = routeToken || pageProps?.publicToken || '';
  const hospitalName =
    pageProps?.tvHospitalName ||
    user?.displayHospitalName ||
    'Clinic';
  const shareUrl =
    pageProps?.shareUrl ||
    (user?.publicQueueToken ? `${window.location.origin}/public/${user.publicQueueToken}/` : '');

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tokensOnly, setTokensOnly] = useState(false);
  const [docStatus, setDocStatus] = useState(
    pageProps?.doctorStatus || globalDocStatus || { inClinic: true, reason: '', expectedReturn: '' }
  );
  const [, setTick] = useState(0);

  const fetchData = useCallback(async () => {
    const tokenQuery = publicToken ? `&token=${encodeURIComponent(publicToken)}` : '';
    const statusQuery = publicToken ? `?token=${encodeURIComponent(publicToken)}` : '';
    try {
      const [qRes, sRes] = await Promise.all([
        fetch(`/api/triage/queue?status=all${tokenQuery}`),
        fetch(`/api/triage/doctor-status${statusQuery}`),
      ]);
      const qData = await qRes.json();
      const sData = await sRes.json();
      if (qData.success && Array.isArray(qData.data)) {
        setPatients(sortQueue(qData.data));
      }
      if (sData.success && sData.data) {
        setDocStatus(sData.data);
        if (!isTvMode) setGlobalDocStatus(sData.data);
      }
    } catch (err) {
      console.error('Public queue fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [publicToken, isTvMode, setGlobalDocStatus]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const applyQueueUpdate = useCallback((data) => {
    if (!data) return;
    if (data.cleared) {
      setPatients([]);
      return;
    }
    if (data.deleted) {
      setPatients((prev) => prev.filter((p) => String(p._id) !== String(data._id)));
      return;
    }
    setPatients((prev) => {
      const idx = prev.findIndex((p) => String(p._id) === String(data._id));
      const next = idx !== -1 ? [...prev.slice(0, idx), data, ...prev.slice(idx + 1)] : [...prev, data];
      return sortQueue(next);
    });
  }, []);

  const handleSocketMessage = useCallback(
    (msg) => {
      if (msg.event === 'queue_updated') {
        applyQueueUpdate(msg.data);
      } else if (msg.event === 'queue_cleared') {
        setPatients([]);
      } else if (msg.event === 'doctor_status_updated' && msg.data) {
        setDocStatus(msg.data);
        if (!isTvMode) setGlobalDocStatus(msg.data);
      }
    },
    [applyQueueUpdate, isTvMode, setGlobalDocStatus]
  );

  const wsConnected = useTriageSocket({
    token: publicToken,
    enabled: true,
    onMessage: handleSocketMessage,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (!wsConnected) {
        fetchData();
      } else {
        setTick((t) => t + 1);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [wsConnected, fetchData]);

  function handleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  async function handleCopyTvLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('TV Waiting Board link copied to clipboard.', 'success');
    } catch {
      showToast(shareUrl, 'info');
    }
  }

  function displayPatientLabel(pt) {
    if (tokensOnly) {
      return pt.tokenCode || `PT-${pt.id || pt._id}`;
    }
    return pt.patientName;
  }

  const waiting = patients.filter((p) => p.status === 'Waiting');
  const inTreatment = patients.filter((p) => p.status === 'In Treatment');

  return (
    <>
      {isTvMode ? (
        <TvNavbar hospitalName={hospitalName} onFullscreen={handleFullscreen} />
      ) : (
        <AppNavbar activeNav="public" />
      )}

      <main
        className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 ${
          isTvMode ? 'max-w-[1400px]' : 'max-w-[1360px]'
        }`}
      >
        <div className="space-y-6">
          {/* Header Card */}
          <div className="surface-card p-6 sm:p-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-zinc-100">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap mb-1.5">
                  <PriorityBadge variant="purple">Live Waiting Board</PriorityBadge>
                  <span id="public-ws-status" className="text-xs text-zinc-500 font-medium">
                    {wsConnected ? 'Live updates active' : loading ? 'Connecting...' : 'Auto-refreshing'}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                  {hospitalName} &mdash; Waiting Room Queue
                </h1>
                <p className="text-sm text-zinc-500 mt-1">
                  Patients are called by clinical urgency and waiting time.
                  <Link
                    to="/priority-rules/"
                    className="font-semibold text-lavender-hover hover:text-ink underline underline-offset-2 ml-1"
                  >
                    How is the order decided?
                  </Link>
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  id="toggle-privacy-mode-btn"
                  onClick={() => setTokensOnly((v) => !v)}
                  className="btn-pill btn-pill--ghost text-xs py-2 px-3.5"
                >
                  {tokensOnly ? 'Show Patient Names' : 'Show Token Only'}
                </button>
                {!isTvMode && (
                  <>
                    <button
                      type="button"
                      id="copy-tv-link-btn"
                      onClick={handleCopyTvLink}
                      className="btn-pill btn-pill--purple text-xs py-2 px-3.5"
                    >
                      Copy TV Link
                    </button>
                    <button
                      type="button"
                      id="public-fullscreen-btn"
                      onClick={handleFullscreen}
                      className="btn-pill btn-pill--black text-xs py-2 px-4"
                    >
                      Fullscreen TV
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 4 Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="text-xs font-medium text-zinc-500">Waiting</div>
                <div id="stat-waiting" className="font-heading text-3xl font-bold text-ink mt-1">
                  {waiting.length}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="text-xs font-medium text-zinc-500">With Doctor</div>
                <div id="stat-in-treatment" className="font-heading text-3xl font-bold text-ink mt-1">
                  {inTreatment.length}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="text-xs font-medium text-zinc-500">Avg Consultation</div>
                <div className="font-heading text-3xl font-bold text-ink mt-1">
                  ~12 <span className="text-sm font-normal text-zinc-500">min</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="text-xs font-medium text-zinc-500">Doctor Presence</div>
                <div id="stat-doctor-presence" className="mt-2">
                  {docStatus.inClinic ? (
                    <PriorityBadge variant="p3">In Clinic</PriorityBadge>
                  ) : (
                    <PriorityBadge variant="away">Away</PriorityBadge>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Grid: Now in Consultation (Left) & Waiting List (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 px-1">
                Now in Consultation
              </h2>
              <div id="now-in-consultation-panel">
                {!docStatus.inClinic ? (
                  <div className="surface-card p-6 border-amber-200 bg-amber-50/40">
                    <PriorityBadge variant="away" className="mb-3">
                      Doctor Temporarily Away
                    </PriorityBadge>
                    <h3 className="text-lg font-bold text-ink">
                      {docStatus.reason || 'Attending Clinical Duties'}
                    </h3>
                    {docStatus.expectedReturn && (
                      <p className="text-xs font-semibold text-amber-800 mt-2">
                        Expected return: {docStatus.expectedReturn}
                      </p>
                    )}
                    <p className="text-xs text-zinc-600 mt-3 leading-relaxed">
                      Your position in the queue remains unchanged. Consultations will resume shortly.
                    </p>
                  </div>
                ) : inTreatment.length === 0 ? (
                  <div className="surface-card p-6 text-center">
                    <PriorityBadge variant="p3" className="mb-2">
                      Room Ready
                    </PriorityBadge>
                    <p className="text-sm font-semibold text-ink">Consultation room available</p>
                    <p className="text-xs text-zinc-500 mt-1">
                      The doctor is ready to call the next patient.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {inTreatment.map((pt) => (
                      <div key={pt._id} className="surface-card p-6 border-emerald-200">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <PriorityBadge variant="p3">In Consultation</PriorityBadge>
                          <span className="font-mono text-xs text-zinc-500">{pt.tokenCode || ''}</span>
                        </div>
                        <h3 className="text-xl font-bold text-ink">{displayPatientLabel(pt)}</h3>
                        <p className="text-xs text-zinc-500 mt-2">Called to Consultation Room 1</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="surface-card p-5 text-xs text-zinc-600 leading-relaxed">
                <div className="font-semibold text-ink mb-1">Clinical Priority Policy</div>
                Urgent medical cases are always called ahead of routine visits. Within the same priority level, patients waiting longer are called first.
                <Link to="/priority-rules/" className="block mt-2 font-semibold text-lavender-hover hover:underline">
                  Read Priority Queue Rules &rarr;
                </Link>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                  Waiting List
                </h2>
                <span id="waiting-count-label" className="text-xs text-zinc-500 font-medium">
                  {loading ? 'Order of call' : `${waiting.length} waiting`}
                </span>
              </div>

              <div id="public-waiting-list" className="space-y-3">
                {loading ? (
                  <QueueSkeletonList />
                ) : waiting.length === 0 ? (
                  <div className="surface-card p-10 text-center">
                    <PriorityBadge variant="p3" className="mb-3">
                      Clear
                    </PriorityBadge>
                    <h3 className="text-base font-bold text-ink">No patients currently waiting</h3>
                    <p className="text-xs text-zinc-500 mt-1">
                      New arrivals registered at the nurse desk appear here automatically.
                    </p>
                  </div>
                ) : (
                  waiting.map((pt, idx) => {
                    const meta = badgeMeta(pt);
                    const isFirst = idx === 0;
                    return (
                      <div
                        key={pt._id}
                        className={`surface-card p-4 sm:p-5 flex items-center justify-between gap-4 ${
                          isFirst ? 'border-lavender bg-lavender-soft/30' : ''
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center font-mono text-sm font-bold shrink-0 ${
                              isFirst
                                ? 'bg-gradient-to-br from-[#FBCFE8] to-[#DBEAFE] text-[#1E1B4B] border border-blue-200'
                                : 'bg-[#E0EEFF]/80 text-[#1E3A8A]'
                            }`}
                          >
                            #{idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-heading font-bold text-base sm:text-lg text-ink truncate">
                                {displayPatientLabel(pt)}
                              </span>
                              {pt.tokenCode && !tokensOnly && (
                                <span className="font-mono text-xs text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-lg">
                                  {pt.tokenCode}
                                </span>
                              )}
                              {isFirst && (
                                <PriorityBadge variant="purple">Next to be called</PriorityBadge>
                              )}
                            </div>
                            <div className="text-xs text-zinc-500 mt-1">
                              {formatWaitTime(pt.createdAt)}
                            </div>
                          </div>
                        </div>
                        <PriorityBadge variant={meta.variant} className="shrink-0">
                          {meta.label}
                        </PriorityBadge>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
