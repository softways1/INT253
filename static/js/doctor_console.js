(function () {
  'use strict';

  const QUICK_AWAY_REASONS = [
    'Emergency Ward / ICU Rounds',
    'Minor OT / Procedure',
    'Meal / Lunch Break',
    'Reviewing Diagnostic Reports',
    'Briefly Stepped Out of Room',
  ];

  const escapeHtml = window.TriageUI.escapeHtml;

  const state = {
    patients: [],
    loading: true,
    filterStatus: 'Waiting',
    searchQuery: '',
    expandedIds: {},
    doctorStatus: window.INITIAL_DOCTOR_STATUS || { inClinic: true, reason: '', expectedReturn: '' },
    criticalAlert: null,
    audioEnabled: true,
    wsConnected: false,
  };

  let pendingConfirmAction = null;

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
    return `Waiting ${Math.floor(mins / 60)}h ${mins % 60}m`;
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

  function playCriticalChime() {
    if (!state.audioEnabled) return;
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
    } catch (e) {}
  }

  function openConfirmModal(title, desc, onConfirm) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-desc').textContent = desc;
    pendingConfirmAction = onConfirm;
    modal.classList.remove('hidden');
  }

  function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    modal.classList.add('hidden');
    pendingConfirmAction = null;
  }

  function openAwayModal() {
    const modal = document.getElementById('away-modal');
    const chipsEl = document.getElementById('quick-away-reasons');
    const reasonInput = document.getElementById('customAwayReason');
    const returnInput = document.getElementById('expectedReturnInput');

    reasonInput.value = '';
    returnInput.value = '';
    chipsEl.innerHTML = QUICK_AWAY_REASONS.map(
      (r) =>
        `<button type="button" data-away-chip="${escapeHtml(r)}" class="px-3 py-1.5 rounded-full text-xs font-medium bg-[#E0EEFF] hover:bg-gradient-to-r hover:from-[#FBCFE8] hover:to-[#DBEAFE] text-[#1E3A8A] hover:text-[#1E1B4B] border border-blue-200/70 cursor-pointer transition-colors">${escapeHtml(r)}</button>`
    ).join('');

    chipsEl.querySelectorAll('[data-away-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reasonInput.value = btn.dataset.awayChip;
      });
    });

    modal.classList.remove('hidden');
  }

  function closeAwayModal() {
    document.getElementById('away-modal').classList.add('hidden');
  }

  function openZoomModal(src) {
    document.getElementById('zoomed-image-el').src = src;
    document.getElementById('zoom-modal').classList.remove('hidden');
  }

  function closeZoomModal() {
    document.getElementById('zoom-modal').classList.add('hidden');
  }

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
          'X-CSRFToken': window.TriageUI.getCookie('csrftoken'),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        state.doctorStatus = data.data;
        closeAwayModal();
        render();
        window.TriageUI.showToast(data.message || 'Presence updated.', 'success');
      } else {
        window.TriageUI.showToast(data.error || 'Could not update presence.', 'error');
      }
    } catch (err) {
      window.TriageUI.showToast('Network error updating presence.', 'error');
    }
  }

  async function updatePatientStatus(id, nextStatus) {
    try {
      const res = await fetch(`/api/triage/patients/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': window.TriageUI.getCookie('csrftoken'),
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        applyQueueUpdate(data.data);
        window.TriageUI.showToast(`Patient moved to ${nextStatus}.`, 'success');
      } else {
        window.TriageUI.showToast(data.error || 'Status update failed.', 'error');
      }
    } catch (err) {
      window.TriageUI.showToast('Network error updating patient.', 'error');
    }
  }

  async function deletePatientRecord(id) {
    try {
      const res = await fetch(`/api/triage/patients/${id}`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': window.TriageUI.getCookie('csrftoken') },
      });
      if (res.ok) {
        state.patients = state.patients.filter((p) => String(p._id) !== String(id));
        render();
        window.TriageUI.showToast('Patient record deleted.', 'info');
      } else {
        window.TriageUI.showToast('Failed to delete record.', 'error');
      }
    } catch (err) {
      window.TriageUI.showToast('Network error deleting record.', 'error');
    }
  }

  async function clearAllPatients() {
    try {
      const res = await fetch('/api/triage/clear', {
        method: 'DELETE',
        headers: { 'X-CSRFToken': window.TriageUI.getCookie('csrftoken') },
      });
      if (res.ok) {
        state.patients = [];
        state.criticalAlert = null;
        render();
        window.TriageUI.showToast('Clinic queue cleared.', 'info');
      }
    } catch (err) {
      window.TriageUI.showToast('Network error clearing queue.', 'error');
    }
  }

  function render() {
    const waiting = state.patients.filter((p) => p.status === 'Waiting');
    const p1 = waiting.filter((p) => p.priorityLevel === 'Critical' || (p.triageScore || 0) >= 70).length;
    const p2 = waiting.filter((p) => p.priorityLevel === 'Moderate' || ((p.triageScore || 0) >= 40 && (p.triageScore || 0) < 70)).length;
    const p3 = waiting.filter((p) => p.priorityLevel === 'Stable' && (p.triageScore || 0) < 40).length;
    const inTreatment = state.patients.filter((p) => p.status === 'In Treatment').length;
    const discharged = state.patients.filter((p) => p.status === 'Discharged').length;

    document.getElementById('doc-stat-p1').textContent = String(p1);
    document.getElementById('doc-stat-p2').textContent = String(p2);
    document.getElementById('doc-stat-p3').textContent = String(p3);
    document.getElementById('doc-stat-active').textContent = String(inTreatment);

    if (window.updateTopbarPresence) {
      window.updateTopbarPresence(state.doctorStatus);
    }

    // Presence toolbar button
    const toolbarEl = document.getElementById('doctor-presence-toolbar');
    if (toolbarEl) {
      if (state.doctorStatus.inClinic) {
        toolbarEl.innerHTML = `
          <span class="priority-badge priority-badge--p3"><span class="priority-dot"></span>In Clinic</span>
          <button type="button" id="open-away-modal-btn" class="btn-pill btn-pill--ghost text-xs py-2 px-3.5">Step Away</button>
        `;
        document.getElementById('open-away-modal-btn').addEventListener('click', openAwayModal);
      } else {
        toolbarEl.innerHTML = `
          <span class="priority-badge priority-badge--away"><span class="priority-dot"></span>Away</span>
          <button type="button" id="mark-in-clinic-btn" class="btn-pill btn-pill--purple text-xs py-2 px-3.5">Mark In Clinic</button>
        `;
        document.getElementById('mark-in-clinic-btn').addEventListener('click', () => updateDoctorPresence(true));
      }
    }

    // Away Banner
    const awayBanner = document.getElementById('doctor-away-banner');
    if (awayBanner) {
      if (!state.doctorStatus.inClinic) {
        awayBanner.className = 'surface-card p-4 sm:p-5 border-amber-200 bg-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3';
        awayBanner.innerHTML = `
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="priority-badge priority-badge--away"><span class="priority-dot"></span>Currently Away</span>
              <span class="text-sm font-semibold text-ink">${escapeHtml(state.doctorStatus.reason || 'Away on Clinical Duties')}</span>
            </div>
            ${
              state.doctorStatus.expectedReturn
                ? `<p class="text-xs text-zinc-600 mt-1">Expected return: ${escapeHtml(state.doctorStatus.expectedReturn)}</p>`
                : ''
            }
          </div>
          <button type="button" id="banner-in-clinic-btn" class="btn-pill btn-pill--black text-xs shrink-0">Confirm In Clinic</button>
        `;
        document.getElementById('banner-in-clinic-btn').addEventListener('click', () => updateDoctorPresence(true));
      } else {
        awayBanner.className = 'hidden';
        awayBanner.innerHTML = '';
      }
    }

    // Critical Alert Banner
    const critBanner = document.getElementById('doctor-critical-banner');
    if (critBanner) {
      if (state.criticalAlert) {
        critBanner.className = 'surface-card p-4 sm:p-5 border-red-200 bg-red-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3';
        critBanner.innerHTML = `
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="priority-badge priority-badge--p1"><span class="priority-dot"></span>P1 Critical Arrival &bull; ${state.criticalAlert.score}/100</span>
              <span class="font-heading font-bold text-sm text-ink">${escapeHtml(state.criticalAlert.patientName)}</span>
            </div>
            <p class="text-xs text-zinc-600 mt-1">Prioritized to the front of the queue at ${escapeHtml(state.criticalAlert.timestamp)}.</p>
          </div>
          <button type="button" id="dismiss-crit-btn" class="btn-pill btn-pill--ghost text-xs shrink-0">Dismiss</button>
        `;
        document.getElementById('dismiss-crit-btn').addEventListener('click', () => {
          state.criticalAlert = null;
          render();
        });
      } else {
        critBanner.className = 'hidden';
        critBanner.innerHTML = '';
      }
    }

    // Tabs
    const tabsEl = document.getElementById('doctor-filter-tabs');
    if (tabsEl) {
      const tabs = [
        { id: 'Waiting', label: `Waiting (${waiting.length})` },
        { id: 'In Treatment', label: `In Treatment (${inTreatment})` },
        { id: 'Discharged', label: `Discharged (${discharged})` },
        { id: 'all', label: `All (${state.patients.length})` },
      ];
      tabsEl.innerHTML = tabs
        .map(
          (t) =>
            `<button type="button" data-filter-tab="${t.id}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer border ${
              state.filterStatus === t.id
                ? 'pill-glow-active bg-gradient-to-r from-[#F9B4DA] to-[#BFDBFE] text-[#1E1B4B]'
                : 'bg-gradient-to-r from-[#FCE7F3] to-[#E0EEFF] text-[#1E1B4B] border-blue-200/60 hover:from-[#FBCFE8] hover:to-[#DBEAFE] active:border-white'
            }">${t.label}</button>`
        )
        .join('');
      tabsEl.querySelectorAll('[data-filter-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.filterStatus = btn.dataset.filterTab;
          render();
        });
      });
    }

    const listEl = document.getElementById('doctor-patient-list');
    if (!listEl || state.loading) return;

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.patients.filter((p) => {
      const statusOk = state.filterStatus === 'all' || p.status === state.filterStatus;
      const searchOk =
        !q ||
        (p.patientName || '').toLowerCase().includes(q) ||
        (p.tokenCode || '').toLowerCase().includes(q) ||
        (p.clinicalReasoning || '').toLowerCase().includes(q);
      return statusOk && searchOk;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="surface-card p-12 text-center">
          <span class="priority-badge priority-badge--purple mb-3">Queue Empty</span>
          <h3 class="text-base font-bold text-ink">${q ? 'No matching patients found' : 'No patients in this view'}</h3>
          <p class="text-xs text-zinc-500 mt-1.5 max-w-md mx-auto">
            ${q ? `No records matched "${escapeHtml(state.searchQuery)}".` : 'Register a patient at the Nurse Station to begin.'}
          </p>
        </div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((pt, idx) => {
        const v = pt.vitals || {};
        const meta = badgeMeta(pt);
        const isOpen = !!state.expandedIds[pt._id];
        const docs = Array.isArray(pt.documents) ? pt.documents : [];
        const risks = Array.isArray(pt.riskFactors) ? pt.riskFactors : [];

        const hrAlert = v.heartRate > 120 || v.heartRate < 50;
        const bpAlert = v.systolicBP > 180 || v.systolicBP < 90;
        const tempAlert = v.temperatureF > 103;

        const actionBtn =
          pt.status === 'Waiting'
            ? `<button type="button" data-status-id="${pt._id}" data-next-status="In Treatment" class="btn-pill btn-pill--black text-xs py-2 px-4">Start Consultation</button>`
            : pt.status === 'In Treatment'
            ? `<button type="button" data-status-id="${pt._id}" data-next-status="Discharged" class="btn-pill btn-pill--purple text-xs py-2 px-4">Discharge</button>`
            : `<button type="button" data-status-id="${pt._id}" data-next-status="Waiting" class="btn-pill btn-pill--ghost text-xs py-2 px-4">Return to Queue</button>`;

        const expandedHtml = isOpen
          ? `
          <div class="mt-4 pt-4 border-t border-zinc-100 space-y-4">
            <div class="p-4 rounded-2xl bg-zinc-50/90 border border-zinc-200/70 space-y-2.5 text-xs">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="font-semibold text-ink uppercase tracking-wider text-[11px]">Clinical Priority Reasoning</span>
                <span class="font-mono text-[11px] text-zinc-500">Score ${pt.triageScore}/100 &bull; ${escapeHtml(pt.scoringEngine || 'Clinical Priority Engine')}</span>
              </div>
              ${pt.clinicalReasoning ? `<p class="text-zinc-700 leading-relaxed">${escapeHtml(pt.clinicalReasoning)}</p>` : ''}
              ${
                risks.length
                  ? `<div class="flex items-center gap-1.5 flex-wrap pt-1">${risks
                      .map((r) => `<span class="px-2.5 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-medium text-zinc-700">${escapeHtml(r)}</span>`)
                      .join('')}</div>`
                  : ''
              }
            </div>
            ${
              pt.patientVerbalNotes
                ? `<div class="p-4 rounded-2xl bg-white border border-zinc-200/80 text-xs">
                    <div class="font-semibold text-zinc-500 uppercase tracking-wider text-[11px] mb-1">Verbal Complaints</div>
                    <p class="text-zinc-700 leading-relaxed whitespace-pre-wrap">${escapeHtml(pt.patientVerbalNotes)}</p>
                  </div>`
                : ''
            }
            ${
              docs.length
                ? `<div class="space-y-3">${docs
                    .map(
                      (doc, dIdx) => `
                    <div class="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 space-y-3">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-semibold text-ink">Document #${dIdx + 1}: ${escapeHtml(doc.fileName)}</span>
                        ${
                          doc.dataUrl
                            ? `<button type="button" data-zoom-src="${escapeHtml(doc.dataUrl)}" class="btn-pill btn-pill--ghost text-[11px] py-1 px-3">Zoom Image</button>`
                            : ''
                        }
                      </div>
                      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div class="bg-white p-3 rounded-xl border border-zinc-200 flex items-center justify-center min-h-[160px]">
                          ${
                            doc.dataUrl
                              ? `<img data-zoom-src="${escapeHtml(doc.dataUrl)}" src="${escapeHtml(doc.dataUrl)}" alt="${escapeHtml(doc.fileName)}" class="max-h-60 object-contain cursor-zoom-in rounded-lg" />`
                              : '<span class="text-xs text-zinc-400">Preview unavailable</span>'
                          }
                        </div>
                        <div class="bg-zinc-900 text-zinc-100 font-mono text-xs p-4 rounded-xl leading-relaxed overflow-y-auto max-h-64 whitespace-pre-wrap">${escapeHtml(doc.ocrText || 'No OCR text extracted.')}</div>
                      </div>
                    </div>`
                    )
                    .join('')}</div>`
                : `<div class="bg-zinc-900 text-zinc-100 font-mono text-xs p-4 rounded-xl leading-relaxed whitespace-pre-wrap">${escapeHtml(pt.rawMedicalNotes || 'No extra clinical notes recorded.')}</div>`
            }
          </div>`
          : '';

        return `
        <article class="surface-card p-5 sm:p-6">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="space-y-2 min-w-0">
              <div class="flex items-center gap-2.5 flex-wrap">
                <span class="font-mono text-xs font-bold text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-lg">#${idx + 1}</span>
                <h3 class="font-heading text-lg font-bold text-ink">${escapeHtml(pt.patientName)}</h3>
                <span class="font-mono text-xs text-zinc-500">${escapeHtml(pt.tokenCode || '')}</span>
                <span class="priority-badge ${meta.cls}">
                  <span class="priority-dot"></span>
                  ${meta.label} &bull; ${pt.triageScore}/100
                </span>
                ${
                  pt.status !== 'Waiting'
                    ? `<span class="priority-badge priority-badge--purple">${escapeHtml(pt.status)}</span>`
                    : ''
                }
                <span class="text-xs text-zinc-500">${formatWaitTime(pt.createdAt)}</span>
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-1 rounded-full font-mono text-xs border ${hrAlert ? 'bg-red-50 text-red-700 border-red-200 font-semibold' : 'bg-zinc-50 text-zinc-700 border-zinc-200'}">
                  HR ${v.heartRate ?? '--'} bpm
                </span>
                <span class="px-2.5 py-1 rounded-full font-mono text-xs border ${bpAlert ? 'bg-red-50 text-red-700 border-red-200 font-semibold' : 'bg-zinc-50 text-zinc-700 border-zinc-200'}">
                  BP ${v.systolicBP ?? '--'}/${v.diastolicBP ?? '--'}
                </span>
                <span class="px-2.5 py-1 rounded-full font-mono text-xs border ${tempAlert ? 'bg-red-50 text-red-700 border-red-200 font-semibold' : 'bg-zinc-50 text-zinc-700 border-zinc-200'}">
                  Temp ${v.temperatureF ?? '--'} F
                </span>
                ${
                  pt.reportCount > 0
                    ? `<span class="px-2.5 py-1 rounded-full text-xs font-medium bg-lavender-soft text-ink">${pt.reportCount} document${pt.reportCount > 1 ? 's' : ''}</span>`
                    : ''
                }
              </div>
            </div>

            <div class="flex items-center gap-2 flex-wrap shrink-0">
              <button type="button" data-toggle-expand="${pt._id}" class="btn-pill btn-pill--ghost text-xs py-2 px-3.5">
                ${isOpen ? 'Hide Details' : 'View Reasoning & OCR'}
              </button>
              ${actionBtn}
              <button type="button" data-delete-id="${pt._id}" data-delete-name="${escapeHtml(pt.patientName)}" class="btn-pill btn-pill--danger-soft text-xs py-2 px-3">
                Delete
              </button>
            </div>
          </div>

          ${expandedHtml}
        </article>`;
      })
      .join('');

    listEl.querySelectorAll('[data-toggle-expand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleExpand;
        state.expandedIds[id] = !state.expandedIds[id];
        render();
      });
    });

    listEl.querySelectorAll('[data-status-id]').forEach((btn) => {
      btn.addEventListener('click', () => updatePatientStatus(btn.dataset.statusId, btn.dataset.nextStatus));
    });

    listEl.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteId;
        const name = btn.dataset.deleteName;
        openConfirmModal(
          'Delete patient record?',
          `Remove ${name} and any attached documents from this clinic queue? This cannot be undone.`,
          () => deletePatientRecord(id)
        );
      });
    });

    listEl.querySelectorAll('[data-zoom-src]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.zoomSrc) openZoomModal(el.dataset.zoomSrc);
      });
    });
  }

  function applyQueueUpdate(data) {
    if (!data) return;
    if (data.cleared) {
      state.patients = [];
      state.criticalAlert = null;
      render();
      return;
    }
    if (data.deleted) {
      state.patients = state.patients.filter((p) => String(p._id) !== String(data._id));
    } else {
      const idx = state.patients.findIndex((p) => String(p._id) === String(data._id));
      if (idx !== -1) {
        state.patients[idx] = data;
      } else {
        state.patients.push(data);
        if ((data.triageScore || 0) >= 70) {
          state.criticalAlert = {
            patientName: data.patientName,
            score: data.triageScore,
            timestamp: new Date().toLocaleTimeString(),
          };
          playCriticalChime();
        }
      }
      state.patients = sortQueue(state.patients);
    }
    render();
  }

  async function fetchQueue() {
    try {
      const [qRes, sRes] = await Promise.all([
        fetch('/api/triage/queue?status=all'),
        fetch('/api/triage/doctor-status'),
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
      console.error('Doctor console fetch error:', err);
    } finally {
      state.loading = false;
      render();
    }
  }

  function connectSocket() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const indicator = document.getElementById('doctor-ws-indicator');
    try {
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/triage/`);
      ws.onopen = () => {
        state.wsConnected = true;
        if (indicator) indicator.textContent = 'Live WebSocket connected';
      };
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.event === 'queue_updated') applyQueueUpdate(msg.data);
          else if (msg.event === 'queue_cleared') {
            state.patients = [];
            state.criticalAlert = null;
            render();
          } else if (msg.event === 'doctor_status_updated' && msg.data) {
            state.doctorStatus = msg.data;
            render();
          }
        } catch (err) {}
      };
      ws.onclose = () => {
        state.wsConnected = false;
        if (indicator) indicator.textContent = 'Reconnecting stream...';
        setTimeout(connectSocket, 3500);
      };
    } catch (err) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('doctor-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        render();
      });
    }

    const audioBtn = document.getElementById('toggle-audio-btn');
    if (audioBtn) {
      audioBtn.addEventListener('click', () => {
        state.audioEnabled = !state.audioEnabled;
        audioBtn.textContent = state.audioEnabled ? 'Audio: On' : 'Audio: Muted';
      });
    }

    const clearBtn = document.getElementById('clear-all-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        openConfirmModal(
          'Clear entire clinic queue?',
          'This removes all waiting, in-treatment, and discharged patient records for your clinic.',
          clearAllPatients
        );
      });
    }

    const refreshBtn = document.getElementById('refresh-queue-btn');
    if (refreshBtn) refreshBtn.addEventListener('click', fetchQueue);

    document.getElementById('close-away-modal-btn')?.addEventListener('click', closeAwayModal);
    document.getElementById('cancel-away-modal-btn')?.addEventListener('click', closeAwayModal);
    document.getElementById('confirm-away-btn')?.addEventListener('click', () => {
      const reason = document.getElementById('customAwayReason').value;
      const expectedReturn = document.getElementById('expectedReturnInput').value;
      updateDoctorPresence(false, reason, expectedReturn);
    });

    document.getElementById('confirm-modal-cancel')?.addEventListener('click', closeConfirmModal);
    document.getElementById('confirm-modal-ok')?.addEventListener('click', () => {
      const fn = pendingConfirmAction;
      closeConfirmModal();
      if (fn) fn();
    });

    document.getElementById('close-zoom-modal-btn')?.addEventListener('click', closeZoomModal);
    document.getElementById('zoom-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'zoom-modal') closeZoomModal();
    });

    fetchQueue();
    connectSocket();

    setInterval(() => {
      if (!state.wsConnected) fetchQueue();
      else render();
    }, 30000);
  });
})();
