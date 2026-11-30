import base64
import hashlib
import json
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from accounts.decorators import verified_login_required
from teletriage_project.react_helpers import render_react_app
from .consumers import hospital_group_name
from .models import DoctorClinicStatus, PatientDocument, PatientRecord
from .services.gemini_scorer import calculate_triage_score, generate_followup_mcqs
from .services.ocr_service import extract_text_from_image

logger = logging.getLogger(__name__)
User = get_user_model()

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB

SAMPLE_PRESCRIPTION_SVG = (
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="760" '
    'viewBox="0 0 600 760" style="background:%23fafafa;font-family:sans-serif">'
    '<rect width="580" height="740" x="10" y="10" rx="14" fill="%23ffffff" stroke="%23cbd5e1" stroke-width="2"/>'
    '<rect width="580" height="92" x="10" y="10" rx="14" fill="%230a0a0a"/>'
    '<text x="32" y="46" fill="%23ffffff" font-size="20" font-weight="900" letter-spacing="0.5">SAI RAM PRIMARY HEALTH CENTER</text>'
    '<text x="32" y="70" fill="%23d4d4d8" font-size="12" font-weight="500">Rural Health Tele-Triage &bull; Reg: MC-2024-9841 &bull; 24x7 Emergency</text>'
    '<line x1="30" y1="120" x2="550" y2="120" stroke="%23e2e8f0" stroke-width="1.5"/>'
    '<text x="30" y="146" fill="%23334155" font-size="13" font-weight="bold">Patient: Rameshwar Yadav (Age: 58 / M)</text>'
    '<text x="390" y="146" fill="%2364748b" font-size="12">Date: Today</text>'
    '<text x="30" y="172" fill="%23475569" font-size="12">Vitals: BP 195/110 mmHg | HR 135 bpm | SpO2 91%</text>'
    '<text x="30" y="222" fill="%239f85f5" font-size="34" font-weight="900" font-style="italic">Rx</text>'
    '<rect x="30" y="240" width="520" height="320" rx="10" fill="%23f8fafc" stroke="%23e2e8f0"/>'
    '<text x="50" y="280" fill="%230f172a" font-size="14" font-weight="bold">1. Tab Aspirin 325 mg &bull; STAT (Chew immediately)</text>'
    '<text x="50" y="322" fill="%230f172a" font-size="14" font-weight="bold">2. Tab Nitroglycerin 0.4 mg &bull; 1 Sublingual PRN</text>'
    '<text x="50" y="364" fill="%230f172a" font-size="14" font-weight="bold">3. Tab Atorvastatin 80 mg &bull; 1 tablet HS</text>'
    '<text x="50" y="415" fill="%23dc2626" font-size="13" font-weight="bold">Emergency Protocol: Rule out Acute Coronary Syndrome (STEMI).</text>'
    '<text x="50" y="438" fill="%23dc2626" font-size="12">Immediate continuous 12-lead ECG monitoring and oxygen therapy.</text>'
    '<text x="30" y="605" fill="%2364748b" font-size="11">Attending Physician Signature &amp; Stamp</text>'
    '<path d="M 30 635 Q 70 605 110 630 T 180 625 T 230 640" fill="none" stroke="%239f85f5" stroke-width="2.5"/>'
    '<circle cx="480" cy="630" r="36" fill="none" stroke="%230a0a0a" stroke-width="2" stroke-dasharray="4,3"/>'
    '<text x="450" y="634" fill="%230a0a0a" font-size="9" font-weight="bold">SAI RAM PHC</text>'
    '</svg>'
)

SAMPLE_PRESCRIPTION_OCR = (
    'SAI RAM PRIMARY HEALTH CENTER\n'
    'Rural Health Tele-Triage - Reg: MC-2024-9841 - 24x7 Emergency\n'
    'Patient: Rameshwar Yadav (Age: 58 / M)\n'
    'Vitals: BP 195/110 mmHg | HR 135 bpm | SpO2 91%\n\n'
    'Rx\n'
    '1. Tab Aspirin 325 mg - STAT (Chew immediately)\n'
    '2. Tab Nitroglycerin 0.4 mg - 1 Sublingual PRN\n'
    '3. Tab Atorvastatin 80 mg - 1 tablet HS\n\n'
    'Emergency Protocol: Rule out Acute Coronary Syndrome (STEMI).\n'
    'Immediate continuous 12-lead ECG monitoring and oxygen therapy.\n\n'
    'Attending Physician Signature: Dr. R. Sharma, MD\n'
    'Seal: SAI RAM PHC'
)


def broadcast_hospital_event(hospital_id, event_name, data):
    """Safely broadcast real-time triage updates to a hospital's WebSocket clients."""
    try:
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                hospital_group_name(hospital_id),
                {
                    'type': 'triage_broadcast',
                    'event_name': event_name,
                    'data': data,
                },
            )
    except Exception as exc:
        logger.warning('[WebSocket] Failed to broadcast %s: %s', event_name, exc)


def _parse_json_body(request):
    if not request.body:
        return {}
    try:
        return json.loads(request.body.decode('utf-8'))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return {}


def _resolve_public_or_auth_hospital(request, token=None):
    """
    Returns (hospital_user, is_public_token_view).
    """
    tok = (token or request.GET.get('token') or '').strip()
    if tok:
        hospital = User.objects.filter(public_queue_token=tok, is_active=True).first()
        return hospital, True

    user = getattr(request, 'user', None)
    if user and user.is_authenticated and getattr(user, 'is_email_verified', False):
        return user, False

    return None, False


# ==================== PAGE VIEWS ====================

@ensure_csrf_cookie
def landing_view(request):
    return render_react_app(
        request,
        'landing',
        'Rural Health Tele-Triage | Priority Queue & Patient Care',
    )


def priority_rules_view(request):
    return render_react_app(
        request,
        'priority_rules',
        'Priority Queue Rules | Rural Health Tele-Triage',
    )


def public_queue_view(request, token=None):
    if token:
        hospital = get_object_or_404(User, public_queue_token=token, is_active=True)
        is_tv_mode = True
    else:
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return redirect('/signin/?next=/public/')
        if not getattr(user, 'is_email_verified', False):
            request.session['pending_verify_email'] = user.email
            return redirect('/verify-otp/')
        hospital = user
        is_tv_mode = False

    doctor_status = DoctorClinicStatus.get_for_hospital(hospital).to_dict()
    share_path = f'/public/{hospital.public_queue_token}/'
    share_url = request.build_absolute_uri(share_path)

    return render_react_app(
        request,
        'public',
        'Public Waiting Room Board | Rural Health Tele-Triage',
        extra={
            'isTvMode': is_tv_mode,
            'publicToken': hospital.public_queue_token if is_tv_mode else '',
            'tvHospitalName': hospital.display_hospital_name,
            'shareUrl': share_url,
            'doctorStatus': doctor_status,
        },
    )


@verified_login_required()
def nurse_station_view(request):
    return render_react_app(
        request,
        'nurse',
        'Nurse Station | Rural Health Tele-Triage',
    )


@verified_login_required()
def doctor_console_view(request):
    return render_react_app(
        request,
        'doctor',
        'Doctor Console | Rural Health Tele-Triage',
        extra={'verifiedToast': request.GET.get('verified') == '1'},
    )


def custom_404_view(request, exception=None):
    return render_react_app(
        request,
        'error_404',
        'Page Not Found | Rural Health Tele-Triage',
        status=404,
    )


def custom_500_view(request):
    return render_react_app(
        request,
        'error_500',
        'Server Error | Rural Health Tele-Triage',
        status=500,
    )


# ==================== REST API ENDPOINTS ====================

@require_http_methods(['GET'])
def health_check(request):
    return JsonResponse({
        'status': 'online',
        'service': 'Rural Clinic Tele-Triage & OCR Records API (Django)',
        'timestamp': timezone.now().isoformat(),
    })


def _parse_intake_payload(request):
    """Parse and validate common intake fields and uploaded files from request."""
    if request.content_type and 'application/json' in request.content_type:
        body = _parse_json_body(request)
    else:
        body = request.POST

    patient_name = (body.get('patientName') or '').strip()
    if not patient_name:
        return None, JsonResponse({'error': 'Patient name is required.'}, status=400)

    try:
        heart_rate = int(float(body.get('heartRate')))
        systolic_bp = int(float(body.get('systolicBP')))
        diastolic_bp = int(float(body.get('diastolicBP')))
        temperature_f = float(body.get('temperatureF'))
    except (TypeError, ValueError):
        return None, JsonResponse(
            {
                'error': (
                    'All vitals (heartRate, systolicBP, diastolicBP, temperatureF) '
                    'must be valid numbers.'
                )
            },
            status=400,
        )

    vitals = {
        'heartRate': heart_rate,
        'systolicBP': systolic_bp,
        'diastolicBP': diastolic_bp,
        'temperatureF': temperature_f,
    }

    uploaded_files = []
    for key in request.FILES:
        uploaded_files.extend(request.FILES.getlist(key))

    for f in uploaded_files:
        content_type = getattr(f, 'content_type', '') or 'image/jpeg'
        if not (content_type.startswith('image/') or content_type == 'application/pdf'):
            return None, JsonResponse(
                {'error': 'Only image files (PNG, JPG, JPEG, WEBP) and PDFs are supported for OCR.'},
                status=400,
            )
        if f.size > MAX_FILE_SIZE_BYTES:
            return None, JsonResponse(
                {'error': f'File "{f.name}" exceeds the 10MB limit.'},
                status=400,
            )

    return {
        'body': body,
        'patient_name': patient_name,
        'heart_rate': heart_rate,
        'systolic_bp': systolic_bp,
        'diastolic_bp': diastolic_bp,
        'temperature_f': temperature_f,
        'vitals': vitals,
        'uploaded_files': uploaded_files,
    }, None


def _extract_documents_with_cache(user_id, uploaded_files, include_data_url=True):
    """Run OCR once per uploaded file buffer (cached briefly per user + SHA-256)."""
    ocr_transcripts = []
    ocr_engines = []
    documents_payload = []

    for idx, f in enumerate(uploaded_files):
        content_type = getattr(f, 'content_type', '') or 'image/jpeg'
        file_bytes = f.read()
        file_name = f.name or f'Prescription #{idx + 1}'

        digest = hashlib.sha256(file_bytes).hexdigest()
        cache_key = f'ocr_cache:{user_id}:{digest}'
        cached = cache.get(cache_key)
        if isinstance(cached, dict) and 'text' in cached:
            ocr_result = cached
        else:
            ocr_result = extract_text_from_image(file_bytes, content_type=content_type)
            cache.set(cache_key, ocr_result, timeout=600)

        ocr_engines.append(ocr_result.get('engine') or 'ocr_unavailable')
        clean_ocr = (ocr_result.get('text') or '').strip()
        if clean_ocr:
            ocr_transcripts.append(f'[Document {idx + 1}: {file_name}]\n{clean_ocr}')

        if include_data_url:
            file_b64 = base64.b64encode(file_bytes).decode('ascii')
            documents_payload.append({
                'file_name': file_name,
                'content_type': content_type,
                'data_url': f'data:{content_type};base64,{file_b64}',
                'ocr_text': clean_ocr,
                'file_size': f'{(f.size / 1024):.1f} KB',
            })

    return ocr_transcripts, ocr_engines, documents_payload


def _format_followup_answers(raw_followup):
    """Parse followUpAnswers JSON/list into clean lines for clinical triage notes."""
    items = raw_followup
    if isinstance(raw_followup, str):
        stripped = raw_followup.strip()
        if not stripped:
            return ''
        try:
            items = json.loads(stripped)
        except (json.JSONDecodeError, ValueError):
            return ''
    if not isinstance(items, list):
        return ''

    lines = []
    for entry in items:
        if not isinstance(entry, dict):
            continue
        q = str(entry.get('question') or '').strip()
        a = str(entry.get('answer') or '').strip()
        if q and a:
            lines.append(f'- Q: {q}\n  A: {a}')
    return '\n'.join(lines)


@verified_login_required(api=True)
@require_http_methods(['POST'])
def generate_follow_up_questions(request):
    try:
        parsed, error_resp = _parse_intake_payload(request)
        if error_resp:
            return error_resp

        body = parsed['body']
        uploaded_files = parsed['uploaded_files']
        ocr_transcripts, ocr_engines, _ = _extract_documents_with_cache(
            request.user.id,
            uploaded_files,
            include_data_url=False,
        )

        verbal_text = (body.get('patientVerbalNotes') or body.get('medicalNotesOverride') or '').strip()
        scanned_text = '\n\n'.join(ocr_transcripts)

        notes_parts = []
        if verbal_text:
            notes_parts.append(f'[PATIENT VERBAL COMPLAINTS & REPORTED SYMPTOMS]:\n{verbal_text}')
        if scanned_text:
            plural = '' if len(uploaded_files) == 1 else 's'
            notes_parts.append(
                f'[SCANNED MEDICAL REPORTS & OCR TRANSCRIPT ({len(uploaded_files)} file{plural})]:\n{scanned_text}'
            )

        mcq_result = generate_followup_mcqs(parsed['vitals'], '\n\n'.join(notes_parts))
        return JsonResponse({
            'success': True,
            'clinicalSummary': mcq_result.get('clinicalSummary', ''),
            'questions': mcq_result.get('questions', []),
            'questionEngine': mcq_result.get('engine', ''),
            'ocrDetails': {
                'engine': ', '.join(dict.fromkeys(ocr_engines)) if ocr_engines else 'none',
                'reportCount': len(uploaded_files),
                'transcript': scanned_text,
            },
        })
    except Exception as exc:
        logger.exception('[TriageController] Error in generate_follow_up_questions')
        return JsonResponse(
            {'error': 'Failed to generate AI follow-up questions.', 'details': str(exc)},
            status=500,
        )


@verified_login_required(api=True)
@require_http_methods(['POST'])
def upload_patient_record(request):
    try:
        parsed, error_resp = _parse_intake_payload(request)
        if error_resp:
            return error_resp

        body = parsed['body']
        patient_name = parsed['patient_name']
        heart_rate = parsed['heart_rate']
        systolic_bp = parsed['systolic_bp']
        diastolic_bp = parsed['diastolic_bp']
        temperature_f = parsed['temperature_f']
        vitals = parsed['vitals']
        uploaded_files = parsed['uploaded_files']

        report_count = len(uploaded_files)
        ocr_transcripts, ocr_engines, documents_payload = _extract_documents_with_cache(
            request.user.id,
            uploaded_files,
            include_data_url=True,
        )

        verbal_text = (body.get('patientVerbalNotes') or body.get('medicalNotesOverride') or '').strip()
        scanned_text = '\n\n'.join(ocr_transcripts)
        followup_text = _format_followup_answers(body.get('followUpAnswers'))

        notes_parts = []
        if verbal_text:
            notes_parts.append(f'[PATIENT VERBAL COMPLAINTS & REPORTED SYMPTOMS]:\n{verbal_text}')
        if scanned_text:
            plural = '' if report_count == 1 else 's'
            notes_parts.append(f'[SCANNED MEDICAL REPORTS & OCR TRANSCRIPT ({report_count} file{plural})]:\n{scanned_text}')
        if followup_text:
            notes_parts.append(f'[AI FOLLOW-UP CLARIFICATION (MCQ)]:\n{followup_text}')
        if not notes_parts:
            notes_parts.append('Patient presents for routine evaluation. No acute distress reported.')

        raw_medical_notes = '\n\n'.join(notes_parts)

        assessment = calculate_triage_score(vitals, raw_medical_notes)
        triage_score = int(assessment.get('triageScore', 0))
        priority_level = assessment.get('priorityLevel') or (
            'Critical' if triage_score >= 70 else 'Moderate' if triage_score >= 40 else 'Stable'
        )
        clinical_reasoning = assessment.get('clinicalReasoning', '')
        risk_factors = assessment.get('riskFactors', [])
        scoring_engine = assessment.get('scoringEngine', 'Clinical Priority Engine')

        patient = PatientRecord.objects.create(
            hospital=request.user,
            patient_name=patient_name,
            heart_rate=heart_rate,
            systolic_bp=systolic_bp,
            diastolic_bp=diastolic_bp,
            temperature_f=temperature_f,
            raw_medical_notes=raw_medical_notes,
            patient_verbal_notes=verbal_text,
            report_count=report_count,
            triage_score=triage_score,
            priority_level=priority_level,
            clinical_reasoning=clinical_reasoning,
            risk_factors=risk_factors,
            scoring_engine=scoring_engine,
            status='Waiting',
        )

        for doc_data in documents_payload:
            PatientDocument.objects.create(patient=patient, **doc_data)

        saved_dict = patient.to_dict()
        broadcast_hospital_event(request.user.id, 'queue_updated', saved_dict)

        return JsonResponse(
            {
                'success': True,
                'message': 'Patient intake evaluated and prioritized successfully.',
                'data': saved_dict,
                'assessment': {
                    'triageScore': triage_score,
                    'priorityLevel': priority_level,
                    'clinicalReasoning': clinical_reasoning,
                    'riskFactors': risk_factors,
                    'scoringEngine': scoring_engine,
                },
                'ocrDetails': {
                    'engine': ', '.join(dict.fromkeys(ocr_engines)) if ocr_engines else 'none',
                    'reportCount': report_count,
                    'hasVerbalNotes': bool(verbal_text),
                },
            },
            status=201,
        )
    except Exception as exc:
        logger.exception('[TriageController] Error in upload_patient_record')
        return JsonResponse(
            {'error': 'Failed to process patient record.', 'details': str(exc)},
            status=500,
        )


@require_http_methods(['GET'])
def get_queue(request):
    try:
        hospital, is_public_token_view = _resolve_public_or_auth_hospital(request)
        if not hospital:
            if request.GET.get('token'):
                return JsonResponse({'error': 'Invalid public queue token.'}, status=404)
            return JsonResponse({'error': 'Authentication required.'}, status=401)

        status_param = request.GET.get('status')
        qs = PatientRecord.objects.filter(hospital=hospital).prefetch_related('documents')

        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)
        elif not status_param:
            qs = qs.filter(status__in=['Waiting', 'In Treatment'])

        ordered_qs = PatientRecord.ordered_queue(qs)
        if is_public_token_view:
            patients = [p.to_public_dict() for p in ordered_qs]
        else:
            patients = [p.to_dict() for p in ordered_qs]

        return JsonResponse({
            'success': True,
            'count': len(patients),
            'data': patients,
        })
    except Exception as exc:
        logger.exception('[TriageController] Error in get_queue')
        return JsonResponse(
            {'error': 'Failed to retrieve triage queue.', 'details': str(exc)},
            status=500,
        )


@verified_login_required(api=True)
@require_http_methods(['PATCH', 'POST'])
def update_patient_status(request, patient_id):
    try:
        body = (
            _parse_json_body(request)
            if request.content_type and 'application/json' in request.content_type
            else request.POST
        )
        next_status = body.get('status')

        if next_status not in ('Waiting', 'In Treatment', 'Discharged'):
            return JsonResponse(
                {'error': 'Invalid status. Must be "Waiting", "In Treatment", or "Discharged".'},
                status=400,
            )

        try:
            patient = PatientRecord.objects.prefetch_related('documents').get(
                pk=patient_id,
                hospital=request.user,
            )
        except PatientRecord.DoesNotExist:
            return JsonResponse({'error': 'Patient not found.'}, status=404)

        patient.status = next_status
        patient.save(update_fields=['status', 'updated_at'])

        updated_dict = patient.to_dict()
        broadcast_hospital_event(request.user.id, 'queue_updated', updated_dict)

        return JsonResponse({
            'success': True,
            'data': updated_dict,
        })
    except Exception as exc:
        logger.exception('[TriageController] Error updating patient status')
        return JsonResponse(
            {'error': 'Failed to update patient status.', 'details': str(exc)},
            status=500,
        )


@verified_login_required(api=True)
@require_http_methods(['DELETE', 'POST'])
def delete_patient(request, patient_id):
    try:
        try:
            patient = PatientRecord.objects.prefetch_related('documents').get(
                pk=patient_id,
                hospital=request.user,
            )
        except PatientRecord.DoesNotExist:
            return JsonResponse({'error': 'Patient record not found.'}, status=404)

        deleted_dict = patient.to_dict()
        patient.delete()

        broadcast_hospital_event(request.user.id, 'queue_updated', {'_id': str(patient_id), 'deleted': True})

        return JsonResponse({
            'success': True,
            'message': 'Patient record removed.',
            'data': deleted_dict,
        })
    except Exception as exc:
        logger.exception('[TriageController] Error deleting patient')
        return JsonResponse({'error': 'Failed to delete record.', 'details': str(exc)}, status=500)


@verified_login_required(api=True)
@require_http_methods(['POST'])
def seed_demo_patients(request):
    try:
        samples = [
            {
                'patient_name': 'Rameshwar Yadav',
                'heart_rate': 135,
                'systolic_bp': 195,
                'diastolic_bp': 110,
                'temperature_f': 98.6,
                'raw_medical_notes': 'Patient reports severe chest pain radiating to jaw and shortness of breath for 1 hour. Diaphoretic and pale.',
                'patient_verbal_notes': 'Severe chest tightness radiating to jaw, sudden cold sweat, dizzy for 1 hour.',
                'report_count': 1,
                'documents': [
                    {
                        'file_name': 'Prescription_SaiRam_01.svg',
                        'content_type': 'image/svg+xml',
                        'data_url': SAMPLE_PRESCRIPTION_SVG,
                        'ocr_text': SAMPLE_PRESCRIPTION_OCR,
                        'file_size': '24.5 KB',
                    }
                ],
            },
            {
                'patient_name': 'Kavita Devi',
                'heart_rate': 104,
                'systolic_bp': 142,
                'diastolic_bp': 92,
                'temperature_f': 104.2,
                'raw_medical_notes': 'Persistent high fever, severe headache, and persistent cough for 3 days. Dehydrated.',
                'patient_verbal_notes': 'Burning high fever for 3 days, shivering with chills and severe headache.',
                'report_count': 0,
                'documents': [],
            },
            {
                'patient_name': 'Suresh Patel',
                'heart_rate': 74,
                'systolic_bp': 118,
                'diastolic_bp': 78,
                'temperature_f': 98.4,
                'raw_medical_notes': 'Routine post-op follow-up for sprained right ankle. Mild localized soreness, no acute distress.',
                'patient_verbal_notes': 'Routine follow-up, mild ankle soreness while walking.',
                'report_count': 0,
                'documents': [],
            },
        ]

        seeded = []
        for item in samples:
            vitals = {
                'heartRate': item['heart_rate'],
                'systolicBP': item['systolic_bp'],
                'diastolicBP': item['diastolic_bp'],
                'temperatureF': item['temperature_f'],
            }
            assessment = calculate_triage_score(vitals, item['raw_medical_notes'])
            triage_score = int(assessment.get('triageScore', 0))
            priority_level = assessment.get('priorityLevel') or (
                'Critical' if triage_score >= 70 else 'Moderate' if triage_score >= 40 else 'Stable'
            )

            patient = PatientRecord.objects.create(
                hospital=request.user,
                patient_name=item['patient_name'],
                heart_rate=item['heart_rate'],
                systolic_bp=item['systolic_bp'],
                diastolic_bp=item['diastolic_bp'],
                temperature_f=item['temperature_f'],
                raw_medical_notes=item['raw_medical_notes'],
                patient_verbal_notes=item['patient_verbal_notes'],
                report_count=item['report_count'],
                triage_score=triage_score,
                priority_level=priority_level,
                clinical_reasoning=assessment.get('clinicalReasoning', ''),
                risk_factors=assessment.get('riskFactors', []),
                scoring_engine=assessment.get('scoringEngine', 'Clinical Priority Engine'),
                status='Waiting',
            )
            for doc in item['documents']:
                PatientDocument.objects.create(patient=patient, **doc)

            patient_dict = patient.to_dict()
            seeded.append(patient_dict)
            broadcast_hospital_event(request.user.id, 'queue_updated', patient_dict)

        return JsonResponse(
            {
                'success': True,
                'message': 'Demo patients seeded successfully.',
                'data': seeded,
            },
            status=201,
        )
    except Exception as exc:
        logger.exception('[TriageController] Error seeding patients')
        return JsonResponse({'error': 'Failed to seed sample patients.', 'details': str(exc)}, status=500)


@verified_login_required(api=True)
@require_http_methods(['DELETE', 'POST'])
def clear_all_patients(request):
    try:
        deleted_count, _ = PatientRecord.objects.filter(hospital=request.user).delete()
        broadcast_hospital_event(request.user.id, 'queue_cleared', {'timestamp': int(timezone.now().timestamp() * 1000)})
        broadcast_hospital_event(request.user.id, 'queue_updated', {'cleared': True})

        return JsonResponse({
            'success': True,
            'message': 'All patient records cleared successfully.',
            'deletedCount': deleted_count,
        })
    except Exception as exc:
        logger.exception('[TriageController] Error clearing patients')
        return JsonResponse({'error': 'Failed to clear patient records.'}, status=500)


@require_http_methods(['GET', 'POST'])
def doctor_status_view(request):
    if request.method == 'GET':
        hospital, _ = _resolve_public_or_auth_hospital(request)
        if not hospital:
            if request.GET.get('token'):
                return JsonResponse({'error': 'Invalid public queue token.'}, status=404)
            return JsonResponse({'error': 'Authentication required.'}, status=401)
        status_obj = DoctorClinicStatus.get_for_hospital(hospital)
        return JsonResponse({'success': True, 'data': status_obj.to_dict()})

    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    if not getattr(user, 'is_email_verified', False):
        return JsonResponse({'error': 'Email verification required.'}, status=403)

    try:
        body = (
            _parse_json_body(request)
            if request.content_type and 'application/json' in request.content_type
            else request.POST
        )
        raw_in_clinic = body.get('inClinic', True)
        if isinstance(raw_in_clinic, bool):
            is_in_clinic = raw_in_clinic
        else:
            is_in_clinic = str(raw_in_clinic).lower() == 'true'

        reason = '' if is_in_clinic else (str(body.get('reason') or '').strip() or 'Away on Clinical Duties')
        expected_return = '' if is_in_clinic else str(body.get('expectedReturn') or '').strip()

        status_obj = DoctorClinicStatus.get_for_hospital(user)
        status_obj.in_clinic = is_in_clinic
        status_obj.reason = reason
        status_obj.expected_return = expected_return
        status_obj.save()

        status_dict = status_obj.to_dict()
        broadcast_hospital_event(user.id, 'doctor_status_updated', status_dict)

        return JsonResponse({
            'success': True,
            'message': f"Doctor status updated to {'In Clinic' if is_in_clinic else 'Away'}",
            'data': status_dict,
        })
    except Exception as exc:
        logger.exception('[TriageController] Error updating doctor status')
        return JsonResponse(
            {'error': 'Failed to update doctor status', 'details': str(exc)},
            status=500,
        )
