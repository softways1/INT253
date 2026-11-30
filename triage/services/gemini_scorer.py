"""
Google Gemini LLM Clinical Triage Scorer & Follow-Up MCQ Generator (Python / Django)

Evaluates patient vitals, verbal complaints, OCR transcripts, and follow-up MCQ answers
using Gemini AI, with an autonomous clinical fallback when offline or unconfigured.
"""
import json
import logging
import os
import ssl
import urllib.error
import urllib.request
import requests
from django.conf import settings

logger = logging.getLogger(__name__)

CANDIDATE_GEMINI_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-flash-latest',
]

GEMINI_SYSTEM_PROMPT = """
You are an expert Chief Emergency Triage Physician AI at a rural hospital triage system.
Your job is to analyze ONE single incoming clinical patient intake record, including vital signs, verbal patient complaints, scanned medical report transcripts, and follow-up clinical clarification Q&A.

CRITICAL ACCURACY RULES:
- Base your assessment STRICTLY on the vital signs, verbal complaints, document text, and follow-up answers provided for this specific patient below.
- NEVER invent, assume, or repeat symptoms (such as chest pain or shortness of breath) unless they are explicitly stated in this patient's intake data.
- Keep clinicalReasoning specific to this patient's exact vitals and reported findings.

You must evaluate the overall acuity and assign:
1. "triageScore": An integer from 0 to 100, where:
   - 70-100: CRITICAL (Priority 1) - Immediate life-threatening physiological danger (e.g. cardiac arrest, severe chest pain, stroke, unresponsive, profound shock, BP >180 or <90, HR >120 or <50, high hyperpyrexia >103F).
   - 40-69: MODERATE (Priority 2) - Urgent attention required within 30-60 mins (e.g. high fever, severe pain, respiratory distress, abnormal vitals, acute infections).
   - 0-39: STABLE (Priority 3) - Non-urgent routine evaluation (e.g. minor sprain, cold, mild headache, normal vitals).
2. "priorityLevel": Exactly one of ["Critical", "Moderate", "Stable"].
3. "clinicalReasoning": A 1-2 sentence concise clinical explanation justifying the score and priority.
4. "riskFactors": A list of short strings identifying specific physiological abnormalities or critical symptoms detected.

You MUST return strictly valid JSON matching this schema:
{
  "triageScore": number,
  "priorityLevel": "Critical" | "Moderate" | "Stable",
  "clinicalReasoning": "string",
  "riskFactors": ["string"]
}
"""

GEMINI_MCQ_PROMPT = """
You are an expert Chief Emergency Triage Physician AI assisting a clinic nurse right before finalizing a patient intake record.
Based STRICTLY on the patient's vital signs, verbal complaints, and OCR-scanned document text provided below, generate 3 concise, high-signal multiple-choice follow-up questions (MCQs) that help clarify red flags, symptom duration, or relevant history so you can predict clinical priority accurately.

RULES:
- Tailor every question specifically to the patient's entered vitals, complaints, or OCR prescription/lab findings.
- Do NOT ask the nurse to re-enter vital numbers that are already provided.
- Keep each question clear and concise (under 20 words).
- Provide 3 or 4 clear, mutually exclusive answer options per question (always include an option such as "None / Not present" or "Not sure" when clinically sensible).
- Return strictly valid JSON matching this exact schema:
{
  "clinicalSummary": "1 short sentence explaining what these questions help clarify.",
  "questions": [
    {
      "id": "q1",
      "question": "string",
      "options": ["string", "string", "string"]
    }
  ]
}
"""


def _to_number(value, default):
    try:
        if value is None or value == '':
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _post_gemini_json(url, payload, timeout=12):
    """
    Execute a POST JSON request to Gemini REST API.
    Uses requests.post first; if Windows certifi lacks a root CA present in the
    OS trust store (SSLError), retries cleanly with ssl.create_default_context().
    """
    try:
        resp = requests.post(url, json=payload, timeout=timeout)
        try:
            data = resp.json()
        except ValueError:
            data = {}
        return resp.status_code, data, resp.text
    except requests.exceptions.SSLError:
        ctx = ssl.create_default_context()
        raw_body = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(
            url,
            data=raw_body,
            headers={'Content-Type': 'application/json'},
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, context=ctx, timeout=timeout) as r:
                text = r.read().decode('utf-8', errors='replace')
                try:
                    data = json.loads(text)
                except ValueError:
                    data = {}
                return r.status, data, text
        except urllib.error.HTTPError as http_err:
            err_text = http_err.read().decode('utf-8', errors='replace')
            try:
                err_data = json.loads(err_text)
            except ValueError:
                err_data = {}
            return http_err.code, err_data, err_text


def _strip_json_fences(raw_text):
    text = (raw_text or '').strip()
    if text.startswith('```'):
        lines = text.splitlines()
        if lines and lines[0].startswith('```'):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith('```'):
            lines = lines[:-1]
        text = '\n'.join(lines).strip()
    return text


def _build_patient_prompt(vitals=None, medical_notes=''):
    vitals = vitals or {}
    return (
        f"\nPATIENT CLINICAL INTAKE DATA:\n"
        f"- Heart Rate: {vitals.get('heartRate', 'Not provided')} BPM\n"
        f"- Blood Pressure: {vitals.get('systolicBP', '--')}/{vitals.get('diastolicBP', '--')} mmHg\n"
        f"- Temperature: {vitals.get('temperatureF', 'Not provided')} °F\n"
        f"- Verbal Complaints, Scanned Reports & Clarifications:\n"
        f"{medical_notes or 'No notes provided'}\n"
    )


def evaluate_clinical_acuity_fallback(vitals=None, patient_notes=''):
    """
    Autonomous clinical acuity evaluator used when Gemini API key is missing or unreachable.
    """
    vitals = vitals or {}
    hr = _to_number(vitals.get('heartRate'), 75)
    sbp = _to_number(vitals.get('systolicBP'), 120)
    dbp = _to_number(vitals.get('diastolicBP'), 80)
    temp = _to_number(vitals.get('temperatureF'), 98.6)
    notes_lower = str(patient_notes or '').lower()

    risk_factors = []
    score = 0

    if hr > 130:
        risk_factors.append(f'Severe Tachycardia ({int(hr) if hr.is_integer() else hr} bpm)')
        score += 35
    elif hr > 100 or hr < 50:
        risk_factors.append(f'Abnormal Heart Rate ({int(hr) if hr.is_integer() else hr} bpm)')
        score += 25

    if sbp > 180 or dbp > 110:
        risk_factors.append(f'Hypertensive Urgency/Crisis ({int(sbp)}/{int(dbp)} mmHg)')
        score += 35
    elif sbp < 90:
        risk_factors.append(f'Hypotension / Shock ({int(sbp)}/{int(dbp)} mmHg)')
        score += 35
    elif sbp > 140 or dbp > 90:
        risk_factors.append(f'Elevated Blood Pressure ({int(sbp)}/{int(dbp)} mmHg)')
        score += 15

    if temp > 103.0:
        risk_factors.append(f'Severe Hyperpyrexia ({temp}°F)')
        score += 25
    elif temp > 100.4:
        risk_factors.append(f'Fever ({temp}°F)')
        score += 15

    high_acuity_triggers = [
        ('chest pain', 'Acute Chest Pain (Possible ACS)'),
        ('shortness of breath', 'Acute Dyspnea / Respiratory Distress'),
        ('breath', 'Breathing Difficulty'),
        ('unresponsive', 'Altered Mental Status / Unresponsive'),
        ('bleeding', 'Active Hemorrhage / Bleeding'),
        ('stroke', 'Suspected Cerebrovascular Event (Stroke)'),
    ]

    for term, label in high_acuity_triggers:
        if term in notes_lower:
            risk_factors.append(label)
            score += 40

    moderate_acuity_triggers = [
        ('fever', 'Febrile Symptoms'),
        ('cough', 'Persistent Cough'),
        ('nausea', 'Nausea / Gastrointestinal Distress'),
        ('vomit', 'Emesis / Vomiting'),
        ('headache', 'Intense Cephalea / Headache'),
        ('dizzy', 'Dizziness / Presyncope'),
    ]

    for term, label in moderate_acuity_triggers:
        if term in notes_lower and not any(label in r for r in risk_factors):
            risk_factors.append(label)
            score += 12

    final_score = min(max(int(round(score)), 5), 100)

    if final_score >= 70:
        priority_level = 'Critical'
        clinical_reasoning = (
            f"Patient exhibits severe clinical instability with {', '.join(risk_factors) or 'acute distress'}, "
            'indicating high risk of deterioration. Immediate clinical intervention indicated.'
        )
    elif final_score >= 40:
        priority_level = 'Moderate'
        clinical_reasoning = (
            f"Patient presents with urgent symptomatic findings including {', '.join(risk_factors) or 'moderate distress'}. "
            'Recommend physician assessment within 30-60 minutes.'
        )
    else:
        priority_level = 'Stable'
        clinical_reasoning = (
            f"Vitals and symptoms are within manageable baseline ranges with low acute risk "
            f"({', '.join(risk_factors) or 'routine presentation'}). Suitable for standard queue monitoring."
        )

    return {
        'triageScore': final_score,
        'priorityLevel': priority_level,
        'clinicalReasoning': clinical_reasoning,
        'riskFactors': risk_factors if risk_factors else ['Standard baseline evaluation'],
        'scoringEngine': 'Gemini Clinical Evaluator (Autonomous)',
    }


def generate_followup_mcqs_fallback(vitals=None, medical_notes=''):
    """
    Context-aware clinical MCQ fallback when Gemini is unavailable or unconfigured.
    """
    vitals = vitals or {}
    hr = _to_number(vitals.get('heartRate'), 75)
    sbp = _to_number(vitals.get('systolicBP'), 120)
    dbp = _to_number(vitals.get('diastolicBP'), 80)
    temp = _to_number(vitals.get('temperatureF'), 98.6)
    notes_lower = str(medical_notes or '').lower()

    questions = []

    if sbp > 140 or dbp > 90 or 'chest' in notes_lower or 'palpitat' in notes_lower:
        questions.append({
            'id': 'q_cardiac',
            'question': 'Is the patient having chest tightness, jaw/arm pain, or breathlessness right now?',
            'options': [
                'Yes — active chest pain or shortness of breath',
                'Mild discomfort on exertion only',
                'No chest pain or breathing trouble',
                'Not sure / Patient cannot answer',
            ],
        })
        questions.append({
            'id': 'q_bp_meds',
            'question': 'Has the patient missed blood pressure or heart medication recently?',
            'options': [
                'Missed prescribed doses (>24 hours)',
                'Took medication today as scheduled',
                'Not taking any heart/BP medication',
                'Unknown medication history',
            ],
        })

    if temp > 100.4 or any(k in notes_lower for k in ('fever', 'cough', 'breath', 'chills')):
        questions.append({
            'id': 'q_fever_duration',
            'question': 'How long has the fever or respiratory symptom lasted?',
            'options': [
                'Less than 24 hours',
                '1 to 3 days',
                'More than 3 days / Worsening',
                'Not sure',
            ],
        })
        questions.append({
            'id': 'q_hydration',
            'question': 'Can the patient drink fluids and stay alert without confusion?',
            'options': [
                'Alert and tolerating oral fluids',
                'Vomiting or unable to keep fluids down',
                'Drowsy, confused, or very weak',
                'Not assessed yet',
            ],
        })

    if hr > 105 or hr < 55 or 'dizzy' in notes_lower or 'bleed' in notes_lower:
        questions.append({
            'id': 'q_perfusion',
            'question': 'Are there any signs of fainting, dizziness on standing, or active bleeding?',
            'options': [
                'Fainting episode or active bleeding present',
                'Mild dizziness only',
                'No dizziness or bleeding',
                'Not sure',
            ],
        })

    if len(questions) < 3:
        questions.append({
            'id': 'q_onset',
            'question': 'When did the primary complaint or reason for today’s visit begin?',
            'options': [
                'Sudden onset (< 2 hours ago)',
                'Today (2 to 24 hours)',
                'Gradual / Ongoing (> 24 hours)',
                'Routine follow-up / Checkup',
            ],
        })
    if len(questions) < 3:
        questions.append({
            'id': 'q_red_flags',
            'question': 'Are any urgent warning signs present (severe pain, breathing trouble, neurological weakness)?',
            'options': [
                'Yes — urgent warning signs reported',
                'Moderate pain or discomfort only',
                'None — patient appears comfortable',
                'Needs closer doctor review',
            ],
        })
    if len(questions) < 3:
        questions.append({
            'id': 'q_comorbid',
            'question': 'Does the patient have diabetes, hypertension, heart disease, or pregnancy?',
            'options': [
                'Yes — chronic condition or pregnancy present',
                'No known chronic conditions',
                'Takes regular clinic medicine (unsure name)',
                'Unknown medical history',
            ],
        })

    selected = questions[:4]
    return {
        'clinicalSummary': 'Clarifying symptom onset, warning signs, and medication context before scoring.',
        'questions': selected,
        'engine': 'Clinical Follow-Up Engine (Autonomous)',
    }


def _sanitize_mcq_payload(parsed, model):
    if not isinstance(parsed, dict):
        return None
    raw_questions = parsed.get('questions')
    if not isinstance(raw_questions, list):
        return None

    clean_questions = []
    for idx, item in enumerate(raw_questions[:4]):
        if not isinstance(item, dict):
            continue
        q_text = str(item.get('question') or '').strip()
        raw_opts = item.get('options')
        if not q_text or not isinstance(raw_opts, list):
            continue
        opts = [str(o).strip() for o in raw_opts if str(o).strip()][:5]
        if len(opts) < 2:
            continue
        clean_questions.append({
            'id': str(item.get('id') or f'q{idx + 1}').strip() or f'q{idx + 1}',
            'question': q_text,
            'options': opts,
        })

    if not clean_questions:
        return None

    summary = str(parsed.get('clinicalSummary') or '').strip() or (
        'Targeted follow-up questions generated from vitals, complaints, and scanned slips.'
    )
    return {
        'clinicalSummary': summary,
        'questions': clean_questions,
        'engine': f'Google Gemini LLM ({model})',
    }


def generate_followup_mcqs_with_gemini(vitals=None, medical_notes=''):
    """
    Generate patient-tailored clinical MCQ follow-up questions using Google Gemini REST API.
    Falls back cleanly to generate_followup_mcqs_fallback() when unconfigured or unreachable.
    """
    vitals = vitals or {}
    api_key = (getattr(settings, 'GEMINI_API_KEY', os.environ.get('GEMINI_API_KEY', '')) or '').strip()

    if api_key and api_key != 'your_gemini_api_key_here':
        prompt = f"{_build_patient_prompt(vitals, medical_notes)}\nGenerate the targeted MCQ JSON.\n"
        payload = {
            'contents': [{'parts': [{'text': f'{GEMINI_MCQ_PROMPT}\n\n{prompt}'}]}],
            'generationConfig': {
                'response_mime_type': 'application/json',
                'temperature': 0.2,
            },
        }
        for model in CANDIDATE_GEMINI_MODELS:
            try:
                url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'
                status, data, text = _post_gemini_json(url, payload, timeout=18)
                if status == 200:
                    candidates = data.get('candidates') or []
                    if candidates:
                        parts = candidates[0].get('content', {}).get('parts') or []
                        if parts and parts[0].get('text'):
                            parsed = json.loads(_strip_json_fences(parts[0]['text']))
                            sanitized = _sanitize_mcq_payload(parsed, model)
                            if sanitized:
                                return sanitized
                else:
                    err_msg = data.get('error', {}).get('message', text[:200])
                    logger.warning('[Gemini MCQ] Model %s returned status %s: %s', model, status, err_msg)
            except Exception as exc:
                logger.warning('[Gemini MCQ] Model %s request error: %s', model, exc)
    else:
        logger.info('[Gemini MCQ] GEMINI_API_KEY not set. Using Autonomous Follow-Up MCQ Engine.')

    return generate_followup_mcqs_fallback(vitals, medical_notes)


def generate_followup_mcqs(vitals=None, medical_notes=''):
    return generate_followup_mcqs_with_gemini(vitals, medical_notes)


def calculate_triage_score_with_gemini(vitals=None, medical_notes=''):
    """
    Evaluates patient intake using Google Gemini REST API, falling back to autonomous scoring on failure.
    """
    vitals = vitals or {}
    api_key = (getattr(settings, 'GEMINI_API_KEY', os.environ.get('GEMINI_API_KEY', '')) or '').strip()

    if api_key and api_key != 'your_gemini_api_key_here':
        prompt = f"{_build_patient_prompt(vitals, medical_notes)}\nEvaluate this patient and return your clinical assessment JSON.\n"
        payload = {
            'contents': [{'parts': [{'text': f'{GEMINI_SYSTEM_PROMPT}\n\n{prompt}'}]}],
            'generationConfig': {
                'response_mime_type': 'application/json',
                'temperature': 0.1,
            },
        }

        for model in CANDIDATE_GEMINI_MODELS:
            try:
                url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'
                status, data, text = _post_gemini_json(url, payload, timeout=18)

                if status == 200:
                    candidates = data.get('candidates') or []
                    if candidates:
                        parts = candidates[0].get('content', {}).get('parts') or []
                        if parts and parts[0].get('text'):
                            parsed = json.loads(_strip_json_fences(parts[0]['text']))
                            score = min(max(int(round(float(parsed.get('triageScore', 0)))), 0), 100)
                            if score >= 70:
                                level = 'Critical'
                            elif score >= 40:
                                level = 'Moderate'
                            else:
                                level = 'Stable'

                            risk_factors = parsed.get('riskFactors')
                            if not isinstance(risk_factors, list):
                                risk_factors = []

                            return {
                                'triageScore': score,
                                'priorityLevel': level,
                                'clinicalReasoning': parsed.get('clinicalReasoning') or 'Assessed by Google Gemini LLM.',
                                'riskFactors': [str(r) for r in risk_factors],
                                'scoringEngine': f'Google Gemini LLM ({model})',
                            }
                else:
                    err_msg = data.get('error', {}).get('message', text[:200])
                    logger.warning('[Gemini Triage] Model %s returned status %s: %s', model, status, err_msg)
            except Exception as exc:
                logger.warning('[Gemini Triage] Model %s request error: %s', model, exc)
    else:
        logger.info('[Gemini Triage] GEMINI_API_KEY not set. Using Autonomous Clinical Triage Engine.')

    return evaluate_clinical_acuity_fallback(vitals, medical_notes)


def calculate_triage_score(vitals=None, medical_notes=''):
    return calculate_triage_score_with_gemini(vitals, medical_notes)
