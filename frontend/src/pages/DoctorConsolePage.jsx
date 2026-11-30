import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useTriageSocket } from '../hooks/useTriageSocket';
import { AppNavbar } from '../components/Navbar';
import { PriorityBadge } from '../components/PriorityBadge';
import { DoctorSkeletonList } from '../components/Skeleton';
import { ConfirmModal, StepAwayModal, ZoomModal } from '../components/Modal';
import { badgeMeta, formatWaitTime, getCookie, sortQueue } from '../utils/triage';

export function DoctorConsolePage() {
  useDocumentTitle('Doctor Console | Rural Health Tele-Triage');
  const { pageProps, doctorStatus, setDoctorStatus, showToast } = useApp();

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('Waiting');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [criticalAlert, setCriticalAlert] = useState(null);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [awayModalOpen, setAwayModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState({ open: false, title: '', desc: '', onConfirm: null });
  const [zoomSrc, setZoomSrc] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    if (pageProps?.verifiedToast) {
      showToast('Clinic email verified. Welcome to your Doctor Console.', 'success');
    }
  }, [pageProps?.verifiedToast, showToast]);

  const playCriticalChime = useCallback(() => {
    if (!audioEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {
      // ignore audio context errors
    }
  }, [audioEnabled]);

  const fetchQueue = useCallback(async () => {
    try {
      const [qRes, sRes] = await Promise.all([
        fetch('/api/triage/queue?status=all'),
        fetch('/api/triage/doctor-status'),
      ]);
      const qData = await qRes.json();
      const sData = await sRes.json();
      if (qData.success && Array.isArray(qData.data)) {
        setPatients(sortQueue(qData.data));
      }
      if (sData.success && sData.data) {
        setDoctorStatus(sData.data);
      }
    } catch (err) {
      console.error('Doctor console fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [setDoctorStatus]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const applyQueueUpdate = useCallback(
    (data) => {
      if (!data) return;
      if (data.cleared) {
        setPatients([]);
        setCriticalAlert(null);
        return;
      }
      if (data.deleted) {
        setPatients((prev) => prev.filter((p) => String(p._id) !== String(data._id)));
        return;
      }
      setPatients((prev) => {
        const idx = prev.findIndex((p) => String(p._id) === String(data._id));
        if (idx !== -1) {
          return sortQueue([...prev.slice(0, idx), data, ...prev.slice(idx + 1)]);
        }
        if ((data.triageScore || 0) >= 70) {
          setCriticalAlert({
            patientName: data.patientName,
            score: data.triageScore,
            timestamp: new Date().toLocaleTimeString(),
          });
          playCriticalChime();
        }
        return sortQueue([...prev, data]);
      });
    },
    [playCriticalChime]
  );

  const handleSocketMessage = useCallback(
    (msg) => {
      if (msg.event === 'queue_updated') {
        applyQueueUpdate(msg.data);
      } else if (msg.event === 'queue_cleared') {
        setPatients([]);
        setCriticalAlert(null);
      } else if (msg.event === 'doctor_status_updated' && msg.data) {
        setDoctorStatus(msg.data);
      }
    },
    [applyQueueUpdate, setDoctorStatus]
  );

  const wsConnected = useTriageSocket({
    token: '',
    enabled: true,
    onMessage: handleSocketMessage,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (!wsConnected) {
        fetchQueue();
      } else {
        setTick((t) => t + 1);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [wsConnected, fetchQueue]);

  async function updateDoctorPresence(inClinic, reason = '', expectedReturn = '') {
    const payload = {
      inClinic: Boolean(inClinic),
      reason: inClinic ? '' : reason.trim() || 'Away on Clinical Duties',
      expectedReturn: inClinic ? '' : expectedReturn.trim(),
    };
    try {
      const res = await fetch('/api/triage/doctor-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDoctorStatus(data.data);
        setAwayModalOpen(false);
        showToast(data.message || 'Presence updated.', 'success');
      } else {
        showToast(data.error || 'Could not update presence.', 'error');
      }
    } catch {
      showToast('Network error updating presence.', 'error');
    }
  }

  async function updatePatientStatus(id, nextStatus) {
    try {
      const res = await fetch(`/api/triage/patients/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        applyQueueUpdate(data.data);
        showToast(`Patient moved to ${nextStatus}.`, 'success');
      } else {
        showToast(data.error || 'Status update failed.', 'error');
      }
    } catch {
      showToast('Network error updating patient.', 'error');
    }
  }

  async function deletePatientRecord(id) {
    try {
      const res = await fetch(`/api/triage/patients/${id}`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
      });
      if (res.ok) {
        setPatients((prev) => prev.filter((p) => String(p._id) !== String(id)));
        showToast('Patient record deleted.', 'info');
      } else {
        showToast('Failed to delete record.', 'error');
      }
    } catch {
      showToast('Network error deleting record.', 'error');
    }
  }

  async function clearAllPatients() {
    try {
      const res = await fetch('/api/triage/clear', {
        method: 'DELETE',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
      });
      if (res.ok) {
        setPatients([]);
        setCriticalAlert(null);
        showToast('Clinic queue cleared.', 'info');
      }
    } catch {
      showToast('Network error clearing queue.', 'error');
    }
  }

  const waiting = patients.filter((p) => p.status === 'Waiting');
  const p1 = waiting.filter((p) => p.priorityLevel === 'Critical' || (p.triageScore || 0) >= 70).length;
  const p2 = waiting.filter(
    (p) => p.priorityLevel === 'Moderate' || ((p.triageScore || 0) >= 40 && (p.triageScore || 0) < 70)
  ).length;
  const p3 = waiting.filter((p) => p.priorityLevel === 'Stable' && (p.triageScore || 0) < 40).length;
  const inTreatment = patients.filter((p) => p.status === 'In Treatment').length;
  const discharged = patients.filter((p) => p.status === 'Discharged').length;

  const tabs = [
    { id: 'Waiting', label: `Waiting (${waiting.length})` },
    { id: 'In Treatment', label: `In Treatment (${inTreatment})` },
    { id: 'Discharged', label: `Discharged (${discharged})` },
    { id: 'all', label: `All (${patients.length})` },
  ];

  const q = searchQuery.trim().toLowerCase();
  const filtered = patients.filter((p) => {
    const statusOk = filterStatus === 'all' || p.status === filterStatus;
    const searchOk =
      !q ||
      (p.patientName || '').toLowerCase().includes(q) ||
      (p.tokenCode || '').toLowerCase().includes(q) ||
      (p.clinicalReasoning || '').toLowerCase().includes(q);
    return statusOk && searchOk;
  });

  return (
    <>
      <AppNavbar activeNav="doctor" />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="space-y-6">
          {/* Header & Tidy Toolbar */}
          <div className="surface-card p-6 sm:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-zinc-100">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap mb-1">
                  <PriorityBadge variant="purple">Physician Workspace</PriorityBadge>
                  <span id="doctor-ws-indicator" className="text-xs text-zinc-500 font-medium">
                    {wsConnected ? 'Live WebSocket connected' : loading ? 'Connecting...' : 'Reconnecting stream...'}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Doctor Console</h1>
                <p className="text-sm text-zinc-500 mt-0.5">
                  Ordered by clinical urgency (P1, P2, P3) and waiting duration.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div id="doctor-presence-toolbar" className="flex items-center gap-2">
                  {doctorStatus.inClinic ? (
                    <>
                      <PriorityBadge variant="p3">In Clinic</PriorityBadge>
                      <button
                        type="button"
                        id="open-away-modal-btn"
                        onClick={() => setAwayModalOpen(true)}
                        className="btn-pill btn-pill--ghost text-xs py-2 px-3.5"
                      >
                        Step Away
                      </button>
                    </>
                  ) : (
                    <>
                      <PriorityBadge variant="away">Away</PriorityBadge>
                      <button
                        type="button"
                        id="mark-in-clinic-btn"
                        onClick={() => updateDoctorPresence(true)}
                        className="btn-pill btn-pill--purple text-xs py-2 px-3.5"
                      >
                        Mark In Clinic
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  id="toggle-audio-btn"
                  onClick={() => setAudioEnabled((v) => !v)}
                  className="btn-pill btn-pill--ghost text-xs py-2 px-3.5"
                >
                  {audioEnabled ? 'Audio: On' : 'Audio: Muted'}
                </button>
                <button
                  type="button"
                  id="clear-all-btn"
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: 'Clear entire clinic queue?',
                      desc: 'This removes all waiting, in-treatment, and discharged patient records for your clinic.',
                      onConfirm: clearAllPatients,
                    })
                  }
                  className="btn-pill btn-pill--danger-soft text-xs py-2 px-3.5"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  id="refresh-queue-btn"
                  onClick={fetchQueue}
                  className="btn-pill btn-pill--black text-xs py-2 px-4"
                >
                  Refresh
                </button>
              </div>
            </div>

            {/* 4 Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">P1 Critical</span>
                  <span className="priority-dot" style={{ background: 'var(--p1-dot)' }} />
                </div>
                <div id="doc-stat-p1" className="font-heading text-3xl font-bold text-ink mt-1.5">
                  {p1}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Score 70&ndash;100 &bull; Immediate</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">P2 Moderate</span>
                  <span className="priority-dot" style={{ background: 'var(--p2-dot)' }} />
                </div>
                <div id="doc-stat-p2" className="font-heading text-3xl font-bold text-ink mt-1.5">
                  {p2}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Score 40&ndash;69 &bull; Urgent</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">P3 Stable</span>
                  <span className="priority-dot" style={{ background: 'var(--p3-dot)' }} />
                </div>
                <div id="doc-stat-p3" className="font-heading text-3xl font-bold text-ink mt-1.5">
                  {p3}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Score 0&ndash;39 &bull; Routine</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50/80 border border-zinc-200/70">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">In Treatment</span>
                  <span className="priority-dot" style={{ background: 'var(--accent-purple)' }} />
                </div>
                <div id="doc-stat-active" className="font-heading text-3xl font-bold text-ink mt-1.5">
                  {inTreatment}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Active consultation</div>
              </div>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-4 border-t border-zinc-100">
              <div id="doctor-filter-tabs" className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterStatus(t.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer border ${
                      filterStatus === t.id
                        ? 'pill-glow-active bg-gradient-to-r from-[#F9B4DA] to-[#BFDBFE] text-[#1E1B4B]'
                        : 'bg-gradient-to-r from-[#FCE7F3] to-[#E0EEFF] text-[#1E1B4B] border-blue-200/60 hover:from-[#FBCFE8] hover:to-[#DBEAFE] active:border-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full md:w-72">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  className="text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="text"
                  id="doctor-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient name or notes..."
                  className="field-input pl-9 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Away Banner */}
          {!doctorStatus.inClinic && (
            <div
              id="doctor-away-banner"
              className="surface-card p-4 sm:p-5 border-amber-200 bg-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <PriorityBadge variant="away">Currently Away</PriorityBadge>
                  <span className="text-sm font-semibold text-ink">
                    {doctorStatus.reason || 'Away on Clinical Duties'}
                  </span>
                </div>
                {doctorStatus.expectedReturn && (
                  <p className="text-xs text-zinc-600 mt-1">
                    Expected return: {doctorStatus.expectedReturn}
                  </p>
                )}
              </div>
              <button
                type="button"
                id="banner-in-clinic-btn"
                onClick={() => updateDoctorPresence(true)}
                className="btn-pill btn-pill--black text-xs shrink-0"
              >
                Confirm In Clinic
              </button>
            </div>
          )}

          {/* Critical Alert Banner */}
          {criticalAlert && (
            <div
              id="doctor-critical-banner"
              className="surface-card p-4 sm:p-5 border-red-200 bg-red-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <PriorityBadge variant="p1">
                    P1 Critical Arrival &bull; {criticalAlert.score}/100
                  </PriorityBadge>
                  <span className="font-heading font-bold text-sm text-ink">
                    {criticalAlert.patientName}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 mt-1">
                  Prioritized to the front of the queue at {criticalAlert.timestamp}.
                </p>
              </div>
              <button
                type="button"
                id="dismiss-crit-btn"
                onClick={() => setCriticalAlert(null)}
                className="btn-pill btn-pill--ghost text-xs shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Patient List */}
          <div id="doctor-patient-list" className="space-y-4">
            {loading ? (
              <DoctorSkeletonList />
            ) : filtered.length === 0 ? (
              <div className="surface-card p-12 text-center">
                <PriorityBadge variant="purple" className="mb-3">
                  Queue Empty
                </PriorityBadge>
                <h3 className="text-base font-bold text-ink">
                  {q ? 'No matching patients found' : 'No patients in this view'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1.5 max-w-md mx-auto">
                  {q ? `No records matched "${searchQuery}".` : 'Register a patient at the Nurse Station to begin.'}
                </p>
              </div>
            ) : (
              filtered.map((pt, idx) => {
                const v = pt.vitals || {};
                const meta = badgeMeta(pt);
                const isOpen = Boolean(expandedIds[pt._id]);
                const docs = Array.isArray(pt.documents) ? pt.documents : [];
                const risks = Array.isArray(pt.riskFactors) ? pt.riskFactors : [];

                const hrAlert = v.heartRate > 120 || v.heartRate < 50;
                const bpAlert = v.systolicBP > 180 || v.systolicBP < 90;
                const tempAlert = v.temperatureF > 103;

                return (
                  <article key={pt._id} className="surface-card p-5 sm:p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-lg">
                            #{idx + 1}
                          </span>
                          <h3 className="font-heading text-lg font-bold text-ink">{pt.patientName}</h3>
                          <span className="font-mono text-xs text-zinc-500">{pt.tokenCode || ''}</span>
                          <PriorityBadge variant={meta.variant}>
                            {meta.label} &bull; {pt.triageScore}/100
                          </PriorityBadge>
                          {pt.status !== 'Waiting' && (
                            <PriorityBadge variant="purple">{pt.status}</PriorityBadge>
                          )}
                          <span className="text-xs text-zinc-500">{formatWaitTime(pt.createdAt)}</span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-1 rounded-full font-mono text-xs border ${
                              hrAlert
                                ? 'bg-red-50 text-red-700 border-red-200 font-semibold'
                                : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            HR {v.heartRate ?? '--'} bpm
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full font-mono text-xs border ${
                              bpAlert
                                ? 'bg-red-50 text-red-700 border-red-200 font-semibold'
                                : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            BP {v.systolicBP ?? '--'}/{v.diastolicBP ?? '--'}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full font-mono text-xs border ${
                              tempAlert
                                ? 'bg-red-50 text-red-700 border-red-200 font-semibold'
                                : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            Temp {v.temperatureF ?? '--'} F
                          </span>
                          {pt.reportCount > 0 && (
                            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-lavender-soft text-ink">
                              {pt.reportCount} document{pt.reportCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [pt._id]: !prev[pt._id] }))
                          }
                          className="btn-pill btn-pill--ghost text-xs py-2 px-3.5"
                        >
                          {isOpen ? 'Hide Details' : 'View Reasoning & OCR'}
                        </button>
                        {pt.status === 'Waiting' ? (
                          <button
                            type="button"
                            onClick={() => updatePatientStatus(pt._id, 'In Treatment')}
                            className="btn-pill btn-pill--black text-xs py-2 px-4"
                          >
                            Start Consultation
                          </button>
                        ) : pt.status === 'In Treatment' ? (
                          <button
                            type="button"
                            onClick={() => updatePatientStatus(pt._id, 'Discharged')}
                            className="btn-pill btn-pill--purple text-xs py-2 px-4"
                          >
                            Discharge
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updatePatientStatus(pt._id, 'Waiting')}
                            className="btn-pill btn-pill--ghost text-xs py-2 px-4"
                          >
                            Return to Queue
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Delete patient record?',
                              desc: `Remove ${pt.patientName} and any attached documents from this clinic queue? This cannot be undone.`,
                              onConfirm: () => deletePatientRecord(pt._id),
                            })
                          }
                          className="btn-pill btn-pill--danger-soft text-xs py-2 px-3"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-zinc-100 space-y-4">
                        <div className="p-4 rounded-2xl bg-zinc-50/90 border border-zinc-200/70 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-semibold text-ink uppercase tracking-wider text-[11px]">
                              Clinical Priority Reasoning
                            </span>
                            <span className="font-mono text-[11px] text-zinc-500">
                              Score {pt.triageScore}/100 &bull; {pt.scoringEngine || 'Clinical Priority Engine'}
                            </span>
                          </div>
                          {pt.clinicalReasoning && (
                            <p className="text-zinc-700 leading-relaxed">{pt.clinicalReasoning}</p>
                          )}
                          {risks.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              {risks.map((r, rIdx) => (
                                <span
                                  key={rIdx}
                                  className="px-2.5 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-medium text-zinc-700"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {pt.patientVerbalNotes && (
                          <div className="p-4 rounded-2xl bg-white border border-zinc-200/80 text-xs">
                            <div className="font-semibold text-zinc-500 uppercase tracking-wider text-[11px] mb-1">
                              Verbal Complaints
                            </div>
                            <p className="text-zinc-700 leading-relaxed whitespace-pre-wrap">
                              {pt.patientVerbalNotes}
                            </p>
                          </div>
                        )}

                        {docs.length > 0 ? (
                          <div className="space-y-3">
                            {docs.map((doc, dIdx) => (
                              <div
                                key={dIdx}
                                className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-ink">
                                    Document #{dIdx + 1}: {doc.fileName}
                                  </span>
                                  {doc.dataUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setZoomSrc(doc.dataUrl)}
                                      className="btn-pill btn-pill--ghost text-[11px] py-1 px-3"
                                    >
                                      Zoom Image
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div className="bg-white p-3 rounded-xl border border-zinc-200 flex items-center justify-center min-h-[160px]">
                                    {doc.dataUrl ? (
                                      <img
                                        src={doc.dataUrl}
                                        alt={doc.fileName}
                                        onClick={() => setZoomSrc(doc.dataUrl)}
                                        className="max-h-60 object-contain cursor-zoom-in rounded-lg"
                                      />
                                    ) : (
                                      <span className="text-xs text-zinc-400">Preview unavailable</span>
                                    )}
                                  </div>
                                  <div className="bg-zinc-900 text-zinc-100 font-mono text-xs p-4 rounded-xl leading-relaxed overflow-y-auto max-h-64 whitespace-pre-wrap">
                                    {doc.ocrText || 'No OCR text extracted.'}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-zinc-900 text-zinc-100 font-mono text-xs p-4 rounded-xl leading-relaxed whitespace-pre-wrap">
                            {pt.rawMedicalNotes || 'No extra clinical notes recorded.'}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      </main>

      <StepAwayModal
        open={awayModalOpen}
        onClose={() => setAwayModalOpen(false)}
        onConfirm={(reason, expectedReturn) => updateDoctorPresence(false, reason, expectedReturn)}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.desc}
        onCancel={() => setConfirmState({ open: false, title: '', desc: '', onConfirm: null })}
        onConfirm={() => {
          const fn = confirmState.onConfirm;
          setConfirmState({ open: false, title: '', desc: '', onConfirm: null });
          if (fn) fn();
        }}
      />

      <ZoomModal src={zoomSrc} onClose={() => setZoomSrc('')} />
    </>
  );
}
