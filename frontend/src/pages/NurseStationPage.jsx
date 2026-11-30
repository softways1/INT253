import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { AppNavbar } from '../components/Navbar';
import { PriorityBadge } from '../components/PriorityBadge';
import { getCookie } from '../utils/triage';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  HeartPulseIcon,
  SparklesIcon,
  ThermometerIcon,
  UserHeartIcon,
} from '../components/nurse/NurseIcons';
import { StepperHeader, WIZARD_STEPS } from '../components/nurse/StepperHeader';
import { VitalCard } from '../components/nurse/VitalCard';
import { BloodPressureGroup } from '../components/nurse/BloodPressureGroup';
import { LiveIntakePanel } from '../components/nurse/LiveIntakePanel';
import { FollowUpMcqModal } from '../components/nurse/FollowUpMcqModal';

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

function evaluateVital(id, valStr) {
  const defaults = {
    heartRate: {
      text: 'Normal adult resting pulse',
      shortNote: 'Awaiting reading',
      color: '#71717A',
      tone: 'neutral',
      status: 'awaiting',
      chipLabel: 'Awaiting',
      error: false,
    },
    temperatureF: {
      text: 'Normal oral body temperature',
      shortNote: 'Awaiting reading',
      color: '#71717A',
      tone: 'neutral',
      status: 'awaiting',
      chipLabel: 'Awaiting',
      error: false,
    },
    systolicBP: {
      text: 'Upper blood pressure reading',
      shortNote: 'Awaiting reading',
      color: '#71717A',
      tone: 'neutral',
      status: 'awaiting',
      chipLabel: 'Awaiting',
      error: false,
    },
    diastolicBP: {
      text: 'Lower blood pressure reading',
      shortNote: 'Awaiting reading',
      color: '#71717A',
      tone: 'neutral',
      status: 'awaiting',
      chipLabel: 'Awaiting',
      error: false,
    },
  };

  if (valStr === '') return defaults[id];
  const num = Number(valStr);
  if (Number.isNaN(num)) {
    return {
      text: 'Enter a valid number.',
      shortNote: 'Invalid number',
      color: '#B91C1C',
      tone: 'critical',
      status: 'critical',
      chipLabel: 'Critical',
      error: true,
    };
  }

  if (id === 'heartRate') {
    if (num > 120 || num < 50) {
      return {
        text: 'Critical range alert (normal 60-100 bpm).',
        shortNote: num < 50 ? 'Severe bradycardia' : 'Severe tachycardia',
        color: '#991B1B',
        tone: 'critical',
        status: 'critical',
        chipLabel: 'Critical',
        error: false,
      };
    }
    if (num < 60) {
      return {
        text: 'Lower resting heart rate (normal 60-100 bpm).',
        shortNote: 'Below 60 bpm',
        color: '#0369A1',
        tone: 'low',
        status: 'low',
        chipLabel: 'Low',
        error: false,
      };
    }
    if (num > 100) {
      return {
        text: 'Elevated heart rate (normal 60-100 bpm).',
        shortNote: 'Above 100 bpm',
        color: '#92400E',
        tone: 'warning',
        status: 'high',
        chipLabel: 'High',
        error: false,
      };
    }
    return {
      text: 'Within normal resting range.',
      shortNote: 'Normal resting pulse',
      color: '#065F46',
      tone: 'normal',
      status: 'normal',
      chipLabel: 'Normal',
      error: false,
    };
  }

  if (id === 'temperatureF') {
    if (num > 103 || num < 95) {
      return {
        text: 'High fever alert (normal 97.8-99.1 F).',
        shortNote: num < 95 ? 'Hypothermia range' : 'Hyperpyrexia >103°F',
        color: '#991B1B',
        tone: 'critical',
        status: 'critical',
        chipLabel: 'Critical',
        error: false,
      };
    }
    if (num < 97.8) {
      return {
        text: 'Below normal oral temperature (97.8-99.1 F).',
        shortNote: 'Below 97.8°F',
        color: '#0369A1',
        tone: 'low',
        status: 'low',
        chipLabel: 'Low',
        error: false,
      };
    }
    if (num > 99.1) {
      return {
        text: num > 100.4 ? 'Fever detected (normal 97.8-99.1 F).' : 'Mildly elevated temp.',
        shortNote: num > 100.4 ? 'Fever range' : 'Slightly elevated',
        color: '#92400E',
        tone: 'warning',
        status: 'high',
        chipLabel: 'High',
        error: false,
      };
    }
    return {
      text: 'Within normal temperature range.',
      shortNote: 'Afebrile baseline',
      color: '#065F46',
      tone: 'normal',
      status: 'normal',
      chipLabel: 'Normal',
      error: false,
    };
  }

  if (id === 'systolicBP') {
    if (num > 180 || num < 90) {
      return {
        text: 'Critical blood pressure alert (normal 90-120 mmHg).',
        shortNote: num < 90 ? 'Hypotensive <90' : 'Hypertensive crisis',
        color: '#991B1B',
        tone: 'critical',
        status: 'critical',
        chipLabel: 'Critical',
        error: false,
      };
    }
    if (num > 120) {
      return {
        text: 'Elevated systolic BP (normal 90-120 mmHg).',
        shortNote: num > 140 ? 'Stage hypertension' : 'Above 120 mmHg',
        color: '#92400E',
        tone: 'warning',
        status: 'high',
        chipLabel: 'High',
        error: false,
      };
    }
    return {
      text: 'Within normal systolic range.',
      shortNote: 'Normal systolic',
      color: '#065F46',
      tone: 'normal',
      status: 'normal',
      chipLabel: 'Normal',
      error: false,
    };
  }

  if (id === 'diastolicBP') {
    if (num > 110 || num < 50) {
      return {
        text: 'Critical diastolic BP alert (normal 60-80 mmHg).',
        shortNote: num < 50 ? 'Critically low <50' : 'Crisis >110 mmHg',
        color: '#991B1B',
        tone: 'critical',
        status: 'critical',
        chipLabel: 'Critical',
        error: false,
      };
    }
    if (num < 60) {
      return {
        text: 'Low diastolic BP (normal 60-80 mmHg).',
        shortNote: 'Below 60 mmHg',
        color: '#0369A1',
        tone: 'low',
        status: 'low',
        chipLabel: 'Low',
        error: false,
      };
    }
    if (num > 80) {
      return {
        text: 'Elevated diastolic BP (normal 60-80 mmHg).',
        shortNote: num > 90 ? 'Hypertensive >90' : 'Above 80 mmHg',
        color: '#92400E',
        tone: 'warning',
        status: 'high',
        chipLabel: 'High',
        error: false,
      };
    }
    return {
      text: 'Within normal diastolic range.',
      shortNote: 'Normal diastolic',
      color: '#065F46',
      tone: 'normal',
      status: 'normal',
      chipLabel: 'Normal',
      error: false,
    };
  }

  return defaults[id];
}

function postFormDataWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('X-CSRFToken', getCookie('csrftoken'));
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
      } catch {
        reject(new Error('Unexpected server response.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload.'));
    xhr.send(formData);
  });
}

export function NurseStationPage() {
  useDocumentTitle('Nurse Station | Rural Health Tele-Triage');
  const { showToast } = useApp();

  const [currentStep, setCurrentStep] = useState(1);
  const [patientName, setPatientName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [heartRate, setHeartRate] = useState('');
  const [temperatureF, setTemperatureF] = useState('');
  const [systolicBP, setSystolicBP] = useState('');
  const [diastolicBP, setDiastolicBP] = useState('');
  const [verbalNotes, setVerbalNotes] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ visible: false, pct: 0, label: 'Uploading documents...' });
  const [resultRecord, setResultRecord] = useState(null);
  const [mcqState, setMcqState] = useState({
    open: false,
    clinicalSummary: '',
    questionEngine: '',
    ocrTranscript: '',
    questions: [],
    answers: {},
  });

  const fileInputRef = useRef(null);

  const hrMeta = useMemo(() => evaluateVital('heartRate', heartRate), [heartRate]);
  const tempMeta = useMemo(() => evaluateVital('temperatureF', temperatureF), [temperatureF]);
  const sbpMeta = useMemo(() => evaluateVital('systolicBP', systolicBP), [systolicBP]);
  const dbpMeta = useMemo(() => evaluateVital('diastolicBP', diastolicBP), [diastolicBP]);

  const filledCount = [
    patientName.trim(),
    heartRate.trim(),
    temperatureF.trim(),
    systolicBP.trim(),
    diastolicBP.trim(),
  ].filter(Boolean).length;

  const isStepOneValid =
    filledCount === 5 &&
    !hrMeta.error &&
    !tempMeta.error &&
    !sbpMeta.error &&
    !dbpMeta.error;

  const liveSummaryStatus = useMemo(() => {
    const notesLower = verbalNotes.toLowerCase();
    const statuses = [hrMeta.status, tempMeta.status, sbpMeta.status, dbpMeta.status];
    const hasCriticalVital = statuses.includes('critical');
    const hasAbnormalVital = statuses.some((s) => s === 'high' || s === 'low');
    const hasCritSymptom = ['chest pain', 'shortness of breath', 'unresponsive', 'bleeding', 'stroke'].some((t) =>
      notesLower.includes(t)
    );

    if (filledCount === 0 && !notesLower.trim()) {
      return { chipStatus: 'awaiting', label: 'Awaiting Vitals', shortLabel: 'Awaiting' };
    }
    if (hasCriticalVital || hasCritSymptom) {
      return { chipStatus: 'critical', label: 'Needs Attention', shortLabel: 'Critical' };
    }
    if (hasAbnormalVital || notesLower.includes('fever')) {
      return { chipStatus: 'high', label: 'Needs Attention', shortLabel: 'Attention' };
    }
    if (filledCount < 5) {
      return { chipStatus: 'progress', label: 'In Progress', shortLabel: 'In Progress' };
    }
    return { chipStatus: 'normal', label: 'All Normal', shortLabel: 'All Normal' };
  }, [filledCount, verbalNotes, hrMeta.status, tempMeta.status, sbpMeta.status, dbpMeta.status]);

  function validateStepOne() {
    setNameTouched(true);
    const name = patientName.trim();
    const hr = heartRate.trim();
    const temp = temperatureF.trim();
    const sbp = systolicBP.trim();
    const dbp = diastolicBP.trim();

    if (!name || !hr || !temp || !sbp || !dbp) {
      showToast('Please enter patient name and all four vital signs before continuing.', 'error');
      return false;
    }
    if (hrMeta.error || tempMeta.error || sbpMeta.error || dbpMeta.error) {
      showToast('Please enter valid numbers for all vital signs.', 'error');
      return false;
    }
    return true;
  }

  function handleNextStep() {
    if (currentStep === 1 && !validateStepOne()) {
      return;
    }
    setCurrentStep((prev) => Math.min(3, prev + 1));
  }

  function handlePrevStep() {
    setCurrentStep((prev) => Math.max(1, prev - 1));
  }

  function handleJumpToStep(stepId) {
    if (stepId <= currentStep) {
      setCurrentStep(stepId);
      return;
    }
    if (currentStep === 1 && !validateStepOne()) {
      return;
    }
    setCurrentStep(stepId);
  }

  function toggleSymptom(sym) {
    const parts = verbalNotes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = parts.findIndex((p) => p.toLowerCase() === sym.toLowerCase());
    if (idx !== -1) parts.splice(idx, 1);
    else parts.push(sym);
    setVerbalNotes(parts.join(', '));
  }

  function addFiles(fileList) {
    const arr = Array.from(fileList || []);
    const valid = arr.filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
    if (valid.length < arr.length) {
      showToast('Only PNG, JPG, WEBP images and PDFs are supported.', 'warning');
    }
    const items = valid.map((file) => ({
      id: Math.random().toString(36).slice(2, 9),
      file,
      name: file.name,
      size: (file.size / 1024).toFixed(1),
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));
    setUploadedFiles((prev) => [...prev, ...items].slice(0, 10));
  }

  function removeFile(id) {
    setUploadedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }

  function clearFiles() {
    uploadedFiles.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    setUploadedFiles([]);
  }

  function handleFillBaseline() {
    setHeartRate('76');
    setTemperatureF('98.6');
    setSystolicBP('120');
    setDiastolicBP('80');
    showToast('Normal adult baseline vitals filled.', 'info', 2500);
  }

  function handleResetForm() {
    setCurrentStep(1);
    setPatientName('');
    setNameTouched(false);
    setHeartRate('');
    setTemperatureF('');
    setSystolicBP('');
    setDiastolicBP('');
    setVerbalNotes('');
    setMcqState({
      open: false,
      clinicalSummary: '',
      questionEngine: '',
      ocrTranscript: '',
      questions: [],
      answers: {},
    });
    clearFiles();
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function buildIntakeFormData(extraFollowUpAnswers = null) {
    const fd = new FormData();
    fd.append('patientName', patientName.trim());
    fd.append('heartRate', heartRate.trim());
    fd.append('temperatureF', temperatureF.trim());
    fd.append('systolicBP', systolicBP.trim());
    fd.append('diastolicBP', diastolicBP.trim());
    const verbal = verbalNotes.trim();
    if (verbal) fd.append('patientVerbalNotes', verbal);
    uploadedFiles.forEach((item) => fd.append('recordImages', item.file));
    if (Array.isArray(extraFollowUpAnswers) && extraFollowUpAnswers.length > 0) {
      fd.append('followUpAnswers', JSON.stringify(extraFollowUpAnswers));
    }
    return fd;
  }

  async function finalizeSubmission(includeAnswers = true) {
    const formattedAnswers = includeAnswers
      ? mcqState.questions
          .filter((q) => Boolean((mcqState.answers[q.id] || '').trim()))
          .map((q) => ({ question: q.question, answer: mcqState.answers[q.id] }))
      : [];

    const fd = buildIntakeFormData(formattedAnswers);
    setSubmitting(true);
    setUploadProgress({
      visible: true,
      pct: 35,
      label: 'Calculating final AI priority...',
    });

    try {
      const result = await postFormDataWithProgress('/api/triage/upload', fd, (pct) => {
        setUploadProgress({
          visible: true,
          pct: Math.max(40, pct),
          label: pct >= 100 ? 'Predicting final clinical score...' : 'Submitting patient record...',
        });
      });

      const record = result.data;
      setResultRecord(record);
      showToast(`${record.patientName} queued with clinical priority score ${record.triageScore}/100.`, 'success');
      handleResetForm();
    } catch (err) {
      showToast(err.message || 'Failed to submit patient record.', 'error');
    } finally {
      setSubmitting(false);
      setUploadProgress({ visible: false, pct: 0, label: 'Uploading documents...' });
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (currentStep < 3) {
      handleNextStep();
      return;
    }
    if (!validateStepOne()) {
      setCurrentStep(1);
      return;
    }

    const fd = buildIntakeFormData();
    setSubmitting(true);
    setUploadProgress({
      visible: true,
      pct: 15,
      label: uploadedFiles.length ? 'Scanning slips & preparing AI questions...' : 'Preparing AI follow-up questions...',
    });

    try {
      const mcqResp = await postFormDataWithProgress('/api/triage/follow-up-questions', fd, (pct) => {
        setUploadProgress({
          visible: true,
          pct: Math.max(20, pct),
          label: pct >= 100 ? 'Google Gemini LLM generating follow-up MCQs...' : 'Uploading slips for OCR...',
        });
      });

      const qs = Array.isArray(mcqResp.questions) ? mcqResp.questions : [];
      if (qs.length > 0) {
        setMcqState({
          open: true,
          clinicalSummary: mcqResp.clinicalSummary || '',
          questionEngine: mcqResp.questionEngine || '',
          ocrTranscript: mcqResp.ocrDetails?.transcript || '',
          questions: qs,
          answers: {},
        });
        setSubmitting(false);
        setUploadProgress({ visible: false, pct: 0, label: 'Uploading documents...' });
        return;
      }

      // If no questions generated, proceed directly to final scoring
      await finalizeSubmission(false);
    } catch (err) {
      showToast(err.message || 'Could not load AI questions. Submitting record directly.', 'warning');
      await finalizeSubmission(false);
    }
  }

  const resultVariant = resultRecord
    ? (resultRecord.priorityLevel || '') === 'Critical' || (resultRecord.triageScore || 0) >= 70
      ? 'p1'
      : (resultRecord.priorityLevel || '') === 'Moderate' || (resultRecord.triageScore || 0) >= 40
      ? 'p2'
      : 'p3'
    : 'p3';

  const nameValid = patientName.trim().length > 0;
  const nameError = nameTouched && !nameValid;

  return (
    <>
      <AppNavbar activeNav="nurse" />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="max-w-6xl mx-auto space-y-6 pb-28 lg:pb-12">
          {/* Clean Page Header */}
          <div className="surface-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Nurse Station</h1>
              <p className="text-sm text-zinc-500 mt-1">
                Complete steps 1 to 3 one by one to evaluate vitals, symptoms, and OCR prescriptions.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <button
                type="button"
                id="fill-baseline-btn"
                onClick={handleFillBaseline}
                className="btn-pill btn-pill--purple text-xs min-h-[44px] py-2.5 px-4"
              >
                <SparklesIcon size={15} />
                <span>Fill Normal Vitals</span>
              </button>
              <Link to="/public/" className="btn-pill btn-pill--black text-xs min-h-[44px] py-2.5 px-4">
                Waiting Board
              </Link>
            </div>
          </div>

          {/* Result Banner */}
          {resultRecord && (
            <div
              id="nurse-result-banner"
              className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <PriorityBadge variant={resultVariant}>
                    {resultRecord.priorityLevel || (resultRecord.triageScore >= 70 ? 'Critical' : resultRecord.triageScore >= 40 ? 'Moderate' : 'Stable')}{' '}
                    &bull; Score {resultRecord.triageScore || 0}/100
                  </PriorityBadge>
                  <span className="text-xs font-mono text-zinc-500">{resultRecord.tokenCode || ''}</span>
                </div>
                <div className="font-heading font-bold text-base text-ink">
                  {resultRecord.patientName} added to priority queue
                </div>
                {resultRecord.clinicalReasoning && (
                  <p className="text-xs text-zinc-600">{resultRecord.clinicalReasoning}</p>
                )}
              </div>
              <Link to="/doctor/" className="btn-pill btn-pill--ghost text-xs min-h-[44px] shrink-0">
                Open Doctor Console
              </Link>
            </div>
          )}

          <form id="nurse-intake-form" noValidate onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN (7 cols): Multi-Step Wizard Card */}
              <div className="lg:col-span-7">
                <section className="surface-card p-5 sm:p-8 space-y-6">
                  {/* Top Header + Stepper */}
                  <div className="space-y-5 pb-5 border-b border-zinc-100">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          Patient Intake Wizard &bull; Step {currentStep} of {WIZARD_STEPS.length}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-bold text-ink mt-0.5">
                          {WIZARD_STEPS[currentStep - 1].title}
                        </h2>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#F2EEFE] text-[#5B21B6] border border-[#DDD6FE] text-[11px] font-semibold shrink-0">
                        {currentStep === 1 ? 'Required Vitals' : 'Optional Step'}
                      </span>
                    </div>

                    <StepperHeader currentStep={currentStep} onJumpToStep={handleJumpToStep} />
                  </div>

                  {/* STEP 1: Patient Identification & Vitals */}
                  {currentStep === 1 && (
                    <div id="wizard-panel-1" className="space-y-5">
                      {/* A. Patient Name Field Card */}
                      <div className="card-stagger-1 rounded-2xl border border-zinc-200/80 bg-white/70 p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="patientName" className="text-sm font-semibold text-zinc-800">
                            Patient Full Name <span className="text-red-500">*</span>
                          </label>
                          {nameValid ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircleIcon size={14} />
                              <span>Entered</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-400 font-medium">Required</span>
                          )}
                        </div>

                        <div
                          className={`gradient-focus-shell ${
                            nameError ? 'gradient-focus-shell--error' : nameValid ? 'gradient-focus-shell--valid' : ''
                          }`.trim()}
                        >
                          <div className="bg-white rounded-[16.5px] flex items-center gap-3 px-3 py-2 min-h-[58px]">
                            <span
                              className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FBCFE8] via-[#E9D5FF] to-[#DBEAFE] text-[#1E1B4B] border border-white shadow-xs flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              <UserHeartIcon size={20} />
                            </span>

                            <input
                              type="text"
                              id="patientName"
                              name="patientName"
                              value={patientName}
                              onChange={(e) => setPatientName(e.target.value)}
                              onBlur={() => setNameTouched(true)}
                              placeholder="e.g. Rameshwar Yadav"
                              required
                              aria-invalid={nameError ? 'true' : 'false'}
                              aria-describedby="patientName-help"
                              className="w-full min-w-0 bg-transparent border-0 outline-none text-base sm:text-[17px] font-semibold text-ink placeholder:italic placeholder:font-normal placeholder:text-zinc-400/85"
                            />

                            {nameValid && (
                              <span
                                className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0"
                                aria-hidden="true"
                              >
                                <CheckCircleIcon size={16} />
                              </span>
                            )}
                          </div>
                        </div>

                        <p
                          id="patientName-help"
                          aria-live="polite"
                          className={`text-xs min-h-[16px] ${
                            nameError ? 'text-red-600 font-medium' : 'text-zinc-500'
                          }`}
                        >
                          {nameError
                            ? 'Please enter the patient’s full name to continue.'
                            : 'Full legal or clinic registration name for queue calling.'}
                        </p>
                      </div>

                      {/* B. Heart Rate & Temperature Grid */}
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        <div className="card-stagger-2">
                          <VitalCard
                            id="heartRate"
                            name="heartRate"
                            label="Heart Rate"
                            icon={HeartPulseIcon}
                            iconTone="rose"
                            rangeBadge="60–100"
                            unit="BPM"
                            placeholder="e.g. 76"
                            value={heartRate}
                            onChange={setHeartRate}
                            step={1}
                            min={20}
                            max={260}
                            baselineDefault={76}
                            scaleMin={30}
                            scaleMax={180}
                            normalMin={60}
                            normalMax={100}
                            inputMode="numeric"
                            meta={hrMeta}
                            helperTooltip="Normal adult resting pulse is 60–100 beats per minute."
                          />
                        </div>

                        <div className="card-stagger-3">
                          <VitalCard
                            id="temperatureF"
                            name="temperatureF"
                            label="Temperature"
                            icon={ThermometerIcon}
                            iconTone="amber"
                            rangeBadge="97.8–99.1"
                            unit="°F"
                            placeholder="e.g. 98.6"
                            value={temperatureF}
                            onChange={setTemperatureF}
                            step={0.1}
                            min={90}
                            max={110}
                            baselineDefault={98.6}
                            scaleMin={94}
                            scaleMax={106}
                            normalMin={97.8}
                            normalMax={99.1}
                            inputMode="decimal"
                            meta={tempMeta}
                            helperTooltip="Normal adult oral body temperature ranges from 97.8 to 99.1 °F."
                          />
                        </div>
                      </div>

                      {/* Unified Blood Pressure Group (Systolic / Diastolic) */}
                      <div className="card-stagger-4">
                        <BloodPressureGroup
                          systolicBP={systolicBP}
                          diastolicBP={diastolicBP}
                          onSystolicChange={setSystolicBP}
                          onDiastolicChange={setDiastolicBP}
                          sbpMeta={sbpMeta}
                          dbpMeta={dbpMeta}
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Verbal Complaints & Symptoms */}
                  {currentStep === 2 && (
                    <div id="wizard-panel-2" className="space-y-5 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-zinc-500">
                          Tap quick symptom tags or describe what the patient reports verbally.
                        </p>
                        <span className="text-[11px] font-semibold text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-full shrink-0">
                          Optional
                        </span>
                      </div>

                      <div id="complaint-chips" className="flex flex-wrap gap-2">
                        {COMMON_SYMPTOMS.map((sym) => {
                          const active = verbalNotes.toLowerCase().includes(sym.toLowerCase());
                          return (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => toggleSymptom(sym)}
                              className={
                                active
                                  ? 'pill-glow-active min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[#F9B4DA] to-[#BFDBFE] text-[#1E1B4B] border transition-all cursor-pointer'
                                  : 'min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium bg-gradient-to-r from-[#FCE7F3] to-[#E0EEFF] hover:from-[#FBCFE8] hover:to-[#DBEAFE] text-[#1E1B4B] border border-blue-200/60 transition-all cursor-pointer'
                              }
                            >
                              + {sym}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label htmlFor="patientVerbalNotes" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          Patient Complaints &amp; Clinical Observations
                        </label>
                        <textarea
                          id="patientVerbalNotes"
                          name="patientVerbalNotes"
                          rows={5}
                          value={verbalNotes}
                          onChange={(e) => setVerbalNotes(e.target.value)}
                          placeholder="Describe pain location, duration, fever onset, breathing difficulty, or dizziness..."
                          className="field-input leading-relaxed"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 3: Prescriptions & Lab Reports Upload (OCR) */}
                  {currentStep === 3 && (
                    <div id="wizard-panel-3" className="space-y-4 pt-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-zinc-500">
                          Upload prescriptions or lab slips (PNG, JPG, WEBP, PDF). Text is extracted automatically via OCR.space.
                        </p>
                        {uploadedFiles.length > 0 ? (
                          <button
                            type="button"
                            id="clear-files-btn"
                            onClick={clearFiles}
                            className="btn-pill btn-pill--danger-soft text-xs py-1 px-3 shrink-0"
                          >
                            Clear
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-full shrink-0">
                            Optional
                          </span>
                        )}
                      </div>

                      {uploadedFiles.length > 0 && (
                        <div id="uploaded-files-list" className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                          {uploadedFiles.map((item, idx) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-50 border border-zinc-200/80 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {item.previewUrl ? (
                                  <img
                                    src={item.previewUrl}
                                    alt={item.name}
                                    className="w-11 h-11 rounded-xl object-cover border border-zinc-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-xl bg-lavender-soft text-ink flex items-center justify-center font-mono font-bold shrink-0">
                                    PDF
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-ink truncate">
                                    #{idx + 1}: {item.name}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 mt-0.5">
                                    {item.size} KB &bull; Ready for OCR
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFile(item.id)}
                                aria-label="Remove file"
                                className="min-w-[44px] min-h-[44px] text-zinc-400 hover:text-red-600 font-bold px-2 py-1 cursor-pointer"
                              >
                                &times;
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div
                        id="nurse-dropzone"
                        tabIndex={0}
                        role="button"
                        aria-label="Upload prescription or lab report files"
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOver(false);
                          addFiles(e.dataTransfer.files);
                        }}
                        className={`rounded-2xl border-2 border-dashed hover:border-lavender hover:bg-lavender-soft/30 p-8 text-center cursor-pointer transition-all ${
                          dragOver ? 'border-lavender bg-lavender-soft/40' : 'border-zinc-300 bg-zinc-50/70'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          id="recordImagesInput"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          multiple
                          onChange={(e) => {
                            addFiles(e.target.files);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                        <div className="w-11 h-11 rounded-2xl bg-white border border-zinc-200 flex items-center justify-center mx-auto mb-3 text-ink shadow-xs">
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" x2="12" y1="3" y2="15" />
                          </svg>
                        </div>
                        <p id="dropzone-title" className="text-sm font-semibold text-ink">
                          {uploadedFiles.length > 0
                            ? '+ Drop another prescription or lab report'
                            : 'Drag & drop prescriptions or lab slips'}
                        </p>
                        <p className="text-xs text-zinc-500 mt-1">or click to browse (up to 10 files)</p>
                      </div>

                      {uploadProgress.visible && (
                        <div id="upload-progress-wrap" className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-medium text-zinc-600">
                            <span id="upload-progress-label">{uploadProgress.label}</span>
                            <span id="upload-progress-pct" className="font-mono">
                              {uploadProgress.pct}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                            <div
                              id="upload-progress-bar"
                              className="h-full bg-lavender transition-all duration-150"
                              style={{ width: `${uploadProgress.pct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bottom Step Navigation Footer */}
                  <div className="pt-5 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {currentStep > 1 && (
                        <button
                          type="button"
                          id="wizard-back-btn"
                          onClick={handlePrevStep}
                          disabled={submitting}
                          className="btn-pill btn-pill--ghost min-h-[46px] py-2.5 px-5 shrink-0"
                        >
                          <ArrowLeftIcon size={16} />
                          <span>Back</span>
                        </button>
                      )}

                      <button
                        type="button"
                        id="reset-nurse-form-btn"
                        onClick={handleResetForm}
                        disabled={submitting}
                        aria-label="Clear form"
                        className="btn-pill btn-pill--ghost min-h-[46px] py-2.5 px-4 text-xs shrink-0"
                      >
                        Clear Form
                      </button>
                    </div>

                    {currentStep < 3 ? (
                      <div
                        className="relative flex-1 min-w-[180px] group"
                        title={currentStep === 1 && !isStepOneValid ? 'Complete all required fields' : undefined}
                      >
                        <button
                          key="wizard-continue-btn"
                          type="button"
                          id="wizard-continue-btn"
                          disabled={currentStep === 1 && !isStepOneValid}
                          onClick={handleNextStep}
                          className="btn-pill btn-pill--black btn-continue-cta w-full min-h-[48px] py-3 px-6 justify-center text-sm"
                        >
                          <span>Continue</span>
                          <ArrowRightIcon size={17} className="cta-arrow" />
                        </button>

                        {currentStep === 1 && !isStepOneValid && (
                          <div
                            role="tooltip"
                            className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-30 whitespace-nowrap px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-medium shadow-lg"
                          >
                            Complete all required fields
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        key="submit-nurse-btn"
                        type="submit"
                        id="submit-nurse-btn"
                        disabled={submitting}
                        className="btn-pill btn-pill--black flex-1 min-w-[200px] min-h-[48px] py-3 px-6 justify-center text-sm"
                      >
                        {submitting ? 'Calculating Priority...' : 'Submit Patient Record'}
                      </button>
                    )}
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN (5 cols): Sticky Live Intake Summary */}
              <div className="lg:col-span-5 lg:sticky lg:top-24">
                <LiveIntakePanel
                  currentStep={currentStep}
                  patientName={patientName}
                  heartRate={heartRate}
                  temperatureF={temperatureF}
                  systolicBP={systolicBP}
                  diastolicBP={diastolicBP}
                  hrMeta={hrMeta}
                  tempMeta={tempMeta}
                  sbpMeta={sbpMeta}
                  dbpMeta={dbpMeta}
                  filledCount={filledCount}
                  uploadedCount={uploadedFiles.length}
                  liveSummaryStatus={liveSummaryStatus}
                  onJumpToStep={handleJumpToStep}
                  onContinue={handleNextStep}
                  isStepOneValid={isStepOneValid}
                />
              </div>
            </div>
          </form>
        </div>
      </main>

      <FollowUpMcqModal
        open={mcqState.open}
        patientName={patientName.trim()}
        clinicalSummary={mcqState.clinicalSummary}
        questionEngine={mcqState.questionEngine}
        ocrTranscript={mcqState.ocrTranscript}
        questions={mcqState.questions}
        answers={mcqState.answers}
        submitting={submitting}
        onSelectAnswer={(qId, option) =>
          setMcqState((prev) => ({
            ...prev,
            answers: { ...prev.answers, [qId]: option },
          }))
        }
        onEditIntake={() => setMcqState((prev) => ({ ...prev, open: false }))}
        onSkipSubmit={() => finalizeSubmission(false)}
        onConfirmSubmit={() => finalizeSubmission(true)}
      />
    </>
  );
}
