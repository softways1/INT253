(function () {
  'use strict';

  const cfg = window.PUBLIC_QUEUE_CONFIG || {};
  const escapeHtml = window.TriageUI.escapeHtml;

  const state = {
    patients: [],
    loading: true,
    doctorStatus: cfg.doctorStatus || { inClinic: true, reason: '', expectedReturn: '' },
    tokensOnly: false,
    wsConnected: false,
  };

  function priorityRankValue(p) {
    if (p.priorityLevel === 'Critical' || (p.triageScore || 0) >= 70) return 0;
    if (p.priorityLevel === 'Moderate' || (p.triageScore || 0) >= 40) return 1;
    return 2;
  }

  function sortQueue(list) {
    return [...list].sort((a, b) => {
      const tierDiff = priorityRankValue(a) - priorityRankValue(b);
      if (tierDiff !== 0) return tierDiff;
      const timeDiff = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      if (timeDiff !== 0) return timeDiff;
      return (b.triageScore || 0) - (a.triageScore || 0);
    });
  }

  function formatWaitTime(createdAt) {
    if (!createdAt) return 'Just arrived';
    const diffMs = Math.max(0, Date.now() - new Date(createdAt).getTime());
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just arrived';
    if (mins < 60) return `Waiting ${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `Waiting ${hrs}h ${rem}m`;
  }

  function badgeMeta(patient) {
    const score = patient.triageScore || 0;
    if (patient.priorityLevel === 'Critical' || score >= 70) {
      return { cls: 'priority-badge--p1', label: 'P1 Critical' };
    }
    if (patient.priorityLevel === 'Moderate' || score >= 40) {
      return { cls: 'priority-badge--p2', label: 'P2 Moderate' };
    }
    return { cls: 'priority-badge--p3', label: 'P3 Stable' };
  }

  function displayPatientLabel(patient) {
    if (state.tokensOnly) {
      return patient.tokenCode || `PT-${patient.id || patient._id}`;
    }
    return patient.patientName;
  }

  function render() {
    const waiting = state.patients.filter((p) => p.status === 'Waiting');
    const inTreatment = state.patients.filter((p) => p.status === 'In Treatment');

    document.getElementById('stat-waiting').textContent = String(waiting.length);
    document.getElementById('stat-in-treatment').textContent = String(inTreatment.length);

    const presenceEl = document.getElementById('stat-doctor-presence');
    if (presenceEl) {
      presenceEl.innerHTML = state.doctorStatus.inClinic
        ? '<span class="priority-badge priority-badge--p3"><span class="priority-dot"></span>In Clinic</span>'
        : '<span class="priority-badge priority-badge--away"><span class="priority-dot"></span>Away</span>';
    }

    if (window.updateTopbarPresence) {
      window.updateTopbarPresence(state.doctorStatus);
    }

    const consultPanel = document.getElementById('now-in-consultation-panel');
    if (consultPanel) {
      if (!state.doctorStatus.inClinic) {
        consultPanel.innerHTML = `
          <div class="surface-card p-6 border-amber-200 bg-amber-50/40">
            <span class="priority-badge priority-badge--away mb-3"><span class="priority-dot"></span>Doctor Temporarily Away</span>
            <h3 class="text-lg font-bold text-ink">${escapeHtml(state.doctorStatus.reason || 'Attending Clinical Duties')}</h3>
            ${
              state.doctorStatus.expectedReturn
                ? `<p class="text-xs font-semibold text-amber-800 mt-2">Expected return: ${escapeHtml(state.doctorStatus.expectedReturn)}</p>`
                : ''
            }
            <p class="text-xs text-zinc-600 mt-3 leading-relaxed">
              Your position in the queue remains unchanged. Consultations will resume shortly.
            </p>
          </div>`;
      } else if (inTreatment.length === 0) {
        consultPanel.innerHTML = `
          <div class="surface-card p-6 text-center">
            <span class="priority-badge priority-badge--p3 mb-2"><span class="priority-dot"></span>Room Ready</span>
            <p class="text-sm font-semibold text-ink">Consultation room available</p>
            <p class="text-xs text-zinc-500 mt-1">The doctor is ready to call the next patient.</p>
          </div>`;
      } else {
        consultPanel.innerHTML = `<div class="space-y-3">${inTreatment
          .map(
            (pt) => `
          <div class="surface-card p-6 border-emerald-200">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="priority-badge priority-badge--p3"><span class="priority-dot"></span>In Consultation</span>
              <span class="font-mono text-xs text-zinc-500">${escapeHtml(pt.tokenCode || '')}</span>
            </div>
            <h3 class="text-xl font-bold text-ink">${escapeHtml(displayPatientLabel(pt))}</h3>
            <p class="text-xs text-zinc-500 mt-2">Called to Consultation Room 1</p>
          </div>`
          )
          .join('')}</div>`;
      }
    }

    const listEl = document.getElementById('public-waiting-list');
    const countLabel = document.getElementById('waiting-count-label');
    if (countLabel) {
      countLabel.textContent = `${waiting.length} waiting`;
    }
    if (!listEl) return;

    if (state.loading) return;

    if (waiting.length === 0) {
      listEl.innerHTML = `
        <div class="surface-card p-10 text-center">
          <span class="priority-badge priority-badge--p3 mb-3"><span class="priority-dot"></span>Clear</span>
          <h3 class="text-base font-bold text-ink">No patients currently waiting</h3>
          <p class="text-xs text-zinc-500 mt-1">New arrivals registered at the nurse desk appear here automatically.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = waiting
      .map((pt, idx) => {
        const meta = badgeMeta(pt);
        const isFirst = idx === 0;
        return `
        <div class="surface-card p-4 sm:p-5 flex items-center justify-between gap-4 ${
          isFirst ? 'border-lavender bg-lavender-soft/30' : ''
        }">
          <div class="flex items-center gap-4 min-w-0">
            <div class="w-10 h-10 rounded-2xl flex items-center justify-center font-mono text-sm font-bold shrink-0 ${
              isFirst ? 'bg-gradient-to-br from-[#FBCFE8] to-[#DBEAFE] text-[#1E1B4B] border border-blue-200' : 'bg-[#E0EEFF]/80 text-[#1E3A8A]'
            }">#${idx + 1}</div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-heading font-bold text-base sm:text-lg text-ink truncate">${escapeHtml(displayPatientLabel(pt))}</span>
                ${
                  pt.tokenCode && !state.tokensOnly
                    ? `<span class="font-mono text-xs text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-lg">${escapeHtml(pt.tokenCode)}</span>`
                    : ''
                }
                ${
                  isFirst
                    ? '<span class="priority-badge priority-badge--purple">Next to be called</span>'
                    : ''
                }
              </div>
              <div class="text-xs text-zinc-500 mt-1">${formatWaitTime(pt.createdAt)}</div>
            </div>
          </div>
          <span class="priority-badge ${meta.cls} shrink-0">
            <span class="priority-dot"></span>
            ${meta.label}
          </span>
        </div>`;
      })
      .join('');
  }

  function applyQueueUpdate(data) {
    if (!data) return;
    if (data.cleared) {
      state.patients = [];
      render();
      return;
    }
    if (data.deleted) {
      state.patients = state.patients.filter((p) => String(p._id) !== String(data._id));
    } else {
      const idx = state.patients.findIndex((p) => String(p._id) === String(data._id));
      if (idx !== -1) state.patients[idx] = data;
      else state.patients.push(data);
      state.patients = sortQueue(state.patients);
    }
    render();
  }

  async function fetchData() {
    const tokenQuery = cfg.token ? `&token=${encodeURIComponent(cfg.token)}` : '';
    const statusQuery = cfg.token ? `?token=${encodeURIComponent(cfg.token)}` : '';
    try {
      const [qRes, sRes] = await Promise.all([
        fetch(`/api/triage/queue?status=all${tokenQuery}`),
        fetch(`/api/triage/doctor-status${statusQuery}`),
      ]);
      const qData = await qRes.json();
      const sData = await sRes.json();
      if (qData.success && Array.isArray(qData.data)) {
        state.patients = sortQueue(qData.data);
      }
      if (sData.success && sData.data) {
        state.doctorStatus = sData.data;
      }
    } catch (err) {
      console.error('Public queue fetch error:', err);
    } finally {
      state.loading = false;
      render();
    }
  }

  function connectSocket() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const path = cfg.token ? `/ws/triage/${encodeURIComponent(cfg.token)}/` : '/ws/triage/';
    const statusEl = document.getElementById('public-ws-status');

    try {
      const ws = new WebSocket(`${proto}//${window.location.host}${path}`);
      ws.onopen = () => {
        state.wsConnected = true;
        if (statusEl) statusEl.textContent = 'Live updates active';
      };
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.event === 'queue_updated') applyQueueUpdate(msg.data);
          else if (msg.event === 'queue_cleared') {
            state.patients = [];
            render();
          } else if (msg.event === 'doctor_status_updated' && msg.data) {
            state.doctorStatus = msg.data;
            render();
          }
        } catch (err) {}
      };
      ws.onclose = () => {
        state.wsConnected = false;
        if (statusEl) statusEl.textContent = 'Auto-refreshing';
        setTimeout(connectSocket, 3500);
      };
    } catch (err) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    const privacyBtn = document.getElementById('toggle-privacy-mode-btn');
    if (privacyBtn) {
      privacyBtn.addEventListener('click', () => {
        state.tokensOnly = !state.tokensOnly;
        privacyBtn.textContent = state.tokensOnly ? 'Show Patient Names' : 'Show Token Only';
        render();
      });
    }

    const copyBtn = document.getElementById('copy-tv-link-btn');
    if (copyBtn && cfg.shareUrl) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(cfg.shareUrl);
          window.TriageUI.showToast('TV Waiting Board link copied to clipboard.', 'success');
        } catch (e) {
          window.TriageUI.showToast(cfg.shareUrl, 'info');
        }
      });
    }

    const fsBtn = document.getElementById('public-fullscreen-btn');
    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      });
    }

    const tvClock = document.getElementById('tv-live-clock');
    if (tvClock) {
      const updateTvClock = () => {
        tvClock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      };
      updateTvClock();
      setInterval(updateTvClock, 1000);
    }

    fetchData();
    connectSocket();

    // Update wait times every 30s and fallback poll when WS offline
    setInterval(() => {
      if (!state.wsConnected) fetchData();
      else render();
    }, 30000);
  });
})();
