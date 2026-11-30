(function () {
  'use strict';

  const COMMON_SYMPTOMS = [
    'Chest pain / tightness',
    'Shortness of breath',
    'High fever with chills',
    'Severe dizziness',
    'Palpitations',
    'Severe headache',
    'Abdominal pain',
    'Persistent vomiting',
  ];

  const DEFAULT_HINTS = {
    heartRate: 'Normal adult resting pulse',
    temperatureF: 'Normal oral body temperature',
    systolicBP: 'Upper blood pressure reading',
    diastolicBP: 'Lower blood pressure reading',
  };

  const escapeHtml = window.TriageUI.escapeHtml;
  let uploadedFiles = [];

  function setTileTone(id, tone) {
    const tile = document.getElementById(`tile-${id}`);
    if (!tile) return;
    tile.classList.remove('border-red-200', 'bg-red-50/40', 'border-amber-200', 'bg-amber-50/40', 'border-emerald-200', 'bg-emerald-50/40', 'border-zinc-200/80', 'bg-zinc-50/70');
    if (tone === 'critical') tile.classList.add('border-red-200', 'bg-red-50/40');
    else if (tone === 'warning') tile.classList.add('border-amber-200', 'bg-amber-50/40');
    else if (tone === 'normal') tile.classList.add('border-emerald-200', 'bg-emerald-50/40');
    else tile.classList.add('border-zinc-200/80', 'bg-zinc-50/70');
  }

  function validateVitalField(id, valStr) {
    const hintEl = document.getElementById(`hint-${id}`);
    const inputEl = document.getElementById(id);
    if (!hintEl || !inputEl) return true;

    if (valStr === '') {
      inputEl.classList.remove('field-input--error');
      hintEl.textContent = DEFAULT_HINTS[id] || '';
      hintEl.style.color = '#71717A';
      setTileTone(id, 'neutral');
      return false;
    }

    const num = Number(valStr);
    if (Number.isNaN(num)) {
      inputEl.classList.add('field-input--error');
      hintEl.textContent = 'Enter a valid number.';
      hintEl.style.color = '#B91C1C';
      setTileTone(id, 'critical');
      return false;
    }

    inputEl.classList.remove('field-input--error');
    if (id === 'heartRate') {
      if (num > 120 || num < 50) {
        hintEl.textContent = 'Critical range alert (normal 60-100 bpm).';
        hintEl.style.color = '#B91C1C';
        setTileTone(id, 'critical');
      } else if (num > 100) {
        hintEl.textContent = 'Elevated heart rate (normal 60-100 bpm).';
        hintEl.style.color = '#B45309';
        setTileTone(id, 'warning');
      } else {
        hintEl.textContent = 'Within normal resting range.';
        hintEl.style.color = '#047857';
        setTileTone(id, 'normal');
      }
    } else if (id === 'temperatureF') {
      if (num > 103) {
        hintEl.textContent = 'High fever alert (normal 97.8-99.1 F).';
        hintEl.style.color = '#B91C1C';
        setTileTone(id, 'critical');
      } else if (num > 100.4) {
        hintEl.textContent = 'Fever detected (normal 97.8-99.1 F).';
        hintEl.style.color = '#B45309';
        setTileTone(id, 'warning');
      } else {
        hintEl.textContent = 'Within normal temperature range.';
        hintEl.style.color = '#047857';
        setTileTone(id, 'normal');
      }
    } else if (id === 'systolicBP') {
      if (num > 180 || num < 90) {
        hintEl.textContent = 'Critical blood pressure alert (normal 90-120 mmHg).';
        hintEl.style.color = '#B91C1C';
        setTileTone(id, 'critical');
      } else if (num > 140) {
        hintEl.textContent = 'Elevated systolic BP (normal 90-120 mmHg).';
        hintEl.style.color = '#B45309';
        setTileTone(id, 'warning');
      } else {
        hintEl.textContent = 'Within normal systolic range.';
        hintEl.style.color = '#047857';
        setTileTone(id, 'normal');
      }
    } else if (id === 'diastolicBP') {
      if (num > 110) {
        hintEl.textContent = 'Critical diastolic BP alert (normal 60-80 mmHg).';
        hintEl.style.color = '#B91C1C';
        setTileTone(id, 'critical');
      } else if (num > 90) {
        hintEl.textContent = 'Elevated diastolic BP (normal 60-80 mmHg).';
        hintEl.style.color = '#B45309';
        setTileTone(id, 'warning');
      } else {
        hintEl.textContent = 'Within normal diastolic range.';
        hintEl.style.color = '#047857';
        setTileTone(id, 'normal');
      }
    }
    return true;
  }

  function updateLiveSummary() {
    const name = (document.getElementById('patientName')?.value || '').trim();
    const hrStr = (document.getElementById('heartRate')?.value || '').trim();
    const tempStr = (document.getElementById('temperatureF')?.value || '').trim();
    const sbpStr = (document.getElementById('systolicBP')?.value || '').trim();
    const dbpStr = (document.getElementById('diastolicBP')?.value || '').trim();
    const notesLower = (document.getElementById('patientVerbalNotes')?.value || '').toLowerCase();

    const nameEl = document.getElementById('summary-patient-name');
    const hrEl = document.getElementById('summary-hr');
    const tempEl = document.getElementById('summary-temp');
    const bpEl = document.getElementById('summary-bp');
    const checkEl = document.getElementById('summary-checklist');
    const docEl = document.getElementById('summary-doc-count');
    const badgeEl = document.getElementById('live-acuity-badge');

    if (nameEl) nameEl.textContent = name || 'New Patient';
    if (hrEl) hrEl.textContent = hrStr ? `${hrStr} bpm` : '-- bpm';
    if (tempEl) tempEl.innerHTML = tempStr ? `${escapeHtml(tempStr)} &deg;F` : '-- &deg;F';
    if (bpEl) bpEl.textContent = sbpStr || dbpStr ? `${sbpStr || '--'}/${dbpStr || '--'}` : '--/--';

    const filledCount = [name, hrStr, tempStr, sbpStr, dbpStr].filter(Boolean).length;
    if (checkEl) checkEl.textContent = `${filledCount} of 5 required fields completed`;
    if (docEl) docEl.textContent = `${uploadedFiles.length} slip${uploadedFiles.length === 1 ? '' : 's'}`;

    if (!badgeEl) return;
    if (filledCount < 2 && !notesLower) {
      badgeEl.className = 'priority-badge priority-badge--purple';
      badgeEl.innerHTML = '<span class="priority-dot"></span><span>Awaiting Vitals</span>';
      return;
    }

    const hr = Number(hrStr || 75);
    const sbp = Number(sbpStr || 120);
    const dbp = Number(dbpStr || 80);
    const temp = Number(tempStr || 98.6);

    const hasCritSymptom = ['chest pain', 'shortness of breath', 'unresponsive', 'bleeding', 'stroke'].some((t) =>
      notesLower.includes(t)
    );
    const isCritical =
      hr > 125 || hr < 50 || sbp > 180 || sbp < 90 || dbp > 110 || temp > 103 || hasCritSymptom;
    const isModerate =
      !isCritical && (hr > 100 || sbp > 140 || dbp > 90 || temp > 100.4 || notesLower.includes('fever'));

    if (isCritical) {
      badgeEl.className = 'priority-badge priority-badge--p1';
      badgeEl.innerHTML = '<span class="priority-dot"></span><span>Likely P1 Critical</span>';
    } else if (isModerate) {
      badgeEl.className = 'priority-badge priority-badge--p2';
      badgeEl.innerHTML = '<span class="priority-dot"></span><span>Likely P2 Moderate</span>';
    } else {
      badgeEl.className = 'priority-badge priority-badge--p3';
      badgeEl.innerHTML = '<span class="priority-dot"></span><span>Likely P3 Stable</span>';
    }
  }

  function syncChipHighlights() {
    const notes = (document.getElementById('patientVerbalNotes')?.value || '').toLowerCase();
    document.querySelectorAll('#complaint-chips [data-symptom]').forEach((btn) => {
      const active = notes.includes(btn.dataset.symptom.toLowerCase());
      btn.className = active
        ? 'pill-glow-active px-3 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[#F9B4DA] to-[#BFDBFE] text-[#1E1B4B] border transition-all cursor-pointer'
        : 'px-3 py-1.5 rounded-full text-xs font-medium bg-gradient-to-r from-[#FCE7F3] to-[#E0EEFF] hover:from-[#FBCFE8] hover:to-[#DBEAFE] text-[#1E1B4B] border border-blue-200/60 transition-all cursor-pointer';
    });
  }

  function renderFiles() {
    const listEl = document.getElementById('uploaded-files-list');
    const clearBtn = document.getElementById('clear-files-btn');
    const titleEl = document.getElementById('dropzone-title');
    if (!listEl || !clearBtn || !titleEl) return;

    if (uploadedFiles.length === 0) {
      listEl.classList.add('hidden');
      listEl.innerHTML = '';
      clearBtn.classList.add('hidden');
      titleEl.textContent = 'Drag & drop prescriptions or lab slips';
      updateLiveSummary();
      return;
    }

    listEl.classList.remove('hidden');
    clearBtn.classList.remove('hidden');
    titleEl.textContent = '+ Drop another prescription or lab report';

    listEl.innerHTML = uploadedFiles
      .map(
        (item, idx) => `
      <div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-50 border border-zinc-200/80 text-xs">
        <div class="flex items-center gap-3 min-w-0">
          ${
            item.previewUrl
              ? `<img src="${item.previewUrl}" alt="${escapeHtml(item.name)}" class="w-11 h-11 rounded-xl object-cover border border-zinc-200 shrink-0" />`
              : `<div class="w-11 h-11 rounded-xl bg-lavender-soft text-ink flex items-center justify-center font-mono font-bold shrink-0">PDF</div>`
          }
          <div class="min-w-0">
            <div class="font-semibold text-ink truncate">#${idx + 1}: ${escapeHtml(item.name)}</div>
            <div class="text-[11px] text-zinc-500 mt-0.5">${item.size} KB &bull; Ready for OCR</div>
          </div>
        </div>
        <button type="button" data-remove-file="${item.id}" aria-label="Remove file" class="text-zinc-400 hover:text-red-600 font-bold px-2 py-1 cursor-pointer">&times;</button>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('[data-remove-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.removeFile;
        const target = uploadedFiles.find((f) => f.id === id);
        if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
        uploadedFiles = uploadedFiles.filter((f) => f.id !== id);
        renderFiles();
      });
    });

    updateLiveSummary();
  }

  function addFiles(fileList) {
    const valid = Array.from(fileList || []).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf'
    );
    if (valid.length < (fileList || []).length) {
      window.TriageUI.showToast('Only PNG, JPG, WEBP images and PDFs are supported.', 'warning');
    }
    const items = valid.map((file) => ({
      id: Math.random().toString(36).slice(2, 9),
      file,
      name: file.name,
      size: (file.size / 1024).toFixed(1),
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));
    uploadedFiles = [...uploadedFiles, ...items].slice(0, 10);
    renderFiles();
  }

  function showResultBanner(record) {
    const el = document.getElementById('nurse-result-banner');
    if (!el || !record) return;
    const score = record.triageScore || 0;
    const level = record.priorityLevel || (score >= 70 ? 'Critical' : score >= 40 ? 'Moderate' : 'Stable');
    const badgeCls =
      level === 'Critical'
        ? 'priority-badge--p1'
        : level === 'Moderate'
        ? 'priority-badge--p2'
        : 'priority-badge--p3';

    el.className = 'surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4';
    el.innerHTML = `
      <div class="space-y-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="priority-badge ${badgeCls}"><span class="priority-dot"></span>${escapeHtml(level)} &bull; Score ${score}/100</span>
          <span class="text-xs font-mono text-zinc-500">${escapeHtml(record.tokenCode || '')}</span>
        </div>
        <div class="font-heading font-bold text-base text-ink">${escapeHtml(record.patientName)} added to priority queue</div>
        ${
          record.clinicalReasoning
            ? `<p class="text-xs text-zinc-600">${escapeHtml(record.clinicalReasoning)}</p>`
            : ''
        }
      </div>
      <a href="/doctor/" class="btn-pill btn-pill--ghost text-xs shrink-0">Open Doctor Console</a>
    `;
  }

  function submitWithProgress(formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/triage/upload', true);
      xhr.setRequestHeader('X-CSRFToken', window.TriageUI.getCookie('csrftoken'));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new Error(data.error || 'Submission failed.'));
        } catch (err) {
          reject(new Error('Unexpected server response.'));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload.'));
      xhr.send(formData);
    });
  }

  function resetAllVitals() {
    ['heartRate', 'temperatureF', 'systolicBP', 'diastolicBP'].forEach((id) => {
      validateVitalField(id, '');
    });
    syncChipHighlights();
    updateLiveSummary();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const chipsEl = document.getElementById('complaint-chips');
    const notesEl = document.getElementById('patientVerbalNotes');
    if (chipsEl && notesEl) {
      chipsEl.innerHTML = COMMON_SYMPTOMS.map(
        (sym) => `<button type="button" data-symptom="${escapeHtml(sym)}">+ ${escapeHtml(sym)}</button>`
      ).join('');
      syncChipHighlights();

      chipsEl.querySelectorAll('[data-symptom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sym = btn.dataset.symptom;
          const parts = notesEl.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const idx = parts.findIndex((p) => p.toLowerCase() === sym.toLowerCase());
          if (idx !== -1) {
            parts.splice(idx, 1);
          } else {
            parts.push(sym);
          }
          notesEl.value = parts.join(', ');
          syncChipHighlights();
          updateLiveSummary();
        });
      });

      notesEl.addEventListener('input', () => {
        syncChipHighlights();
        updateLiveSummary();
      });
    }

    const nameInput = document.getElementById('patientName');
    if (nameInput) nameInput.addEventListener('input', updateLiveSummary);

    ['heartRate', 'temperatureF', 'systolicBP', 'diastolicBP'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => {
          validateVitalField(id, el.value);
          updateLiveSummary();
        });
      }
    });

    const baselineBtn = document.getElementById('fill-baseline-btn');
    if (baselineBtn) {
      baselineBtn.addEventListener('click', () => {
        const defaults = { heartRate: '76', temperatureF: '98.6', systolicBP: '120', diastolicBP: '80' };
        Object.entries(defaults).forEach(([id, val]) => {
          const el = document.getElementById(id);
          if (el) {
            el.value = val;
            validateVitalField(id, val);
          }
        });
        updateLiveSummary();
        window.TriageUI.showToast('Normal adult baseline vitals filled.', 'info', 2500);
      });
    }

    const dropzone = document.getElementById('nurse-dropzone');
    const fileInput = document.getElementById('recordImagesInput');
    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      dropzone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      fileInput.addEventListener('change', (e) => {
        addFiles(e.target.files);
        fileInput.value = '';
      });
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('border-lavender', 'bg-lavender-soft/40');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('border-lavender', 'bg-lavender-soft/40');
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('border-lavender', 'bg-lavender-soft/40');
        addFiles(e.dataTransfer.files);
      });
    }

    const clearBtn = document.getElementById('clear-files-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        uploadedFiles.forEach((f) => {
          if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
        });
        uploadedFiles = [];
        renderFiles();
      });
    }

    const form = document.getElementById('nurse-intake-form');
    const resetBtn = document.getElementById('reset-nurse-form-btn');
    if (resetBtn && form) {
      resetBtn.addEventListener('click', () => {
        form.reset();
        uploadedFiles.forEach((f) => {
          if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
        });
        uploadedFiles = [];
        renderFiles();
        resetAllVitals();
      });
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('patientName').value.trim();
        const hr = document.getElementById('heartRate').value.trim();
        const temp = document.getElementById('temperatureF').value.trim();
        const sbp = document.getElementById('systolicBP').value.trim();
        const dbp = document.getElementById('diastolicBP').value.trim();
        const verbal = notesEl.value.trim();

        if (!name || !hr || !temp || !sbp || !dbp) {
          window.TriageUI.showToast('Please enter patient name and all four vital signs.', 'error');
          return;
        }

        const fd = new FormData();
        fd.append('patientName', name);
        fd.append('heartRate', hr);
        fd.append('temperatureF', temp);
        fd.append('systolicBP', sbp);
        fd.append('diastolicBP', dbp);
        if (verbal) fd.append('patientVerbalNotes', verbal);
        uploadedFiles.forEach((item) => fd.append('recordImages', item.file));

        const submitBtn = document.getElementById('submit-nurse-btn');
        const progressWrap = document.getElementById('upload-progress-wrap');
        const progressBar = document.getElementById('upload-progress-bar');
        const progressPct = document.getElementById('upload-progress-pct');
        const progressLbl = document.getElementById('upload-progress-label');

        submitBtn.disabled = true;
        submitBtn.textContent = 'Calculating Priority...';
        progressWrap.classList.remove('hidden');
        progressBar.style.width = '10%';
        progressPct.textContent = '10%';
        progressLbl.textContent = uploadedFiles.length ? 'Uploading & scanning slips...' : 'Evaluating vitals...';

        try {
          const result = await submitWithProgress(fd, (pct) => {
            const visualPct = Math.max(15, pct);
            progressBar.style.width = `${visualPct}%`;
            progressPct.textContent = `${visualPct}%`;
            if (pct >= 100) {
              progressLbl.textContent = 'Scoring clinical priority...';
            }
          });

          const record = result.data;
          showResultBanner(record);
          window.TriageUI.showToast(
            `${record.patientName} queued with clinical priority score ${record.triageScore}/100.`,
            'success'
          );

          form.reset();
          const fileInputEl = document.getElementById('recordImagesInput');
          if (fileInputEl) fileInputEl.value = '';
          uploadedFiles.forEach((f) => {
            if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
          });
          uploadedFiles = [];
          renderFiles();
          resetAllVitals();
        } catch (err) {
          window.TriageUI.showToast(err.message || 'Failed to submit patient record.', 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Submit Patient Record';
          progressWrap.classList.add('hidden');
          progressBar.style.width = '0%';
        }
      });
    }

    updateLiveSummary();
  });
})();
