import io
import json
from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from PIL import Image

from .models import DoctorClinicStatus, PatientDocument, PatientRecord
from .services.gemini_scorer import (
    evaluate_clinical_acuity_fallback,
    generate_followup_mcqs,
)
from .services.ocr_service import (
    DEFAULT_MOCK_OCR_TEXT,
    OCR_SPACE_MAX_BYTES,
    _prepare_payload_for_ocr_space,
    extract_text_from_image,
)

User = get_user_model()


def _make_test_png_bytes():
    buf = io.BytesIO()
    img = Image.new('RGB', (120, 60), color=(255, 255, 255))
    img.save(buf, format='PNG')
    return buf.getvalue()


class TriageScorerAndOcrTests(TestCase):
    def test_fallback_critical_patient_scores_high(self):
        result = evaluate_clinical_acuity_fallback(
            vitals={'heartRate': 138, 'systolicBP': 195, 'diastolicBP': 110, 'temperatureF': 98.6},
            patient_notes='Severe chest pain and shortness of breath',
        )
        self.assertGreaterEqual(result['triageScore'], 70)
        self.assertEqual(result['priorityLevel'], 'Critical')
        self.assertTrue(len(result['riskFactors']) >= 2)

    def test_fallback_stable_patient_scores_low(self):
        result = evaluate_clinical_acuity_fallback(
            vitals={'heartRate': 74, 'systolicBP': 118, 'diastolicBP': 78, 'temperatureF': 98.4},
            patient_notes='Routine ankle sprain follow-up',
        )
        self.assertLess(result['triageScore'], 40)
        self.assertEqual(result['priorityLevel'], 'Stable')

    def test_ocr_manual_override_and_empty_fallback(self):
        override = extract_text_from_image(b'', manual_override_text='  BP 180/100  ')
        self.assertEqual(override['engine'], 'manual_override')
        self.assertEqual(override['text'], 'BP 180/100')

        empty = extract_text_from_image(b'')
        self.assertEqual(empty['engine'], 'empty_buffer')
        self.assertEqual(empty['text'], '')
        self.assertNotIn('chest pain', empty['text'].lower())

    @override_settings(OCR_SPACE_API_KEY='helloworld', GEMINI_API_KEY='')
    @patch('triage.services.ocr_service.requests.post')
    def test_ocr_space_success_and_headers(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            'OCRExitCode': 1,
            'IsErroredOnProcessing': False,
            'ParsedResults': [{'ParsedText': 'Rx Tab Aspirin 325mg STAT\r\n'}],
        }
        mock_post.return_value = mock_resp

        result = extract_text_from_image(_make_test_png_bytes(), content_type='image/png')
        self.assertEqual(result['engine'], 'ocr_space')
        self.assertEqual(result['text'], 'Rx Tab Aspirin 325mg STAT')
        call_kwargs = mock_post.call_args.kwargs
        self.assertEqual(call_kwargs['headers']['apikey'], 'helloworld')
        self.assertEqual(call_kwargs['data']['OCREngine'], '2')
        self.assertEqual(call_kwargs['data']['filetype'], 'PNG')

    @override_settings(OCR_SPACE_API_KEY='helloworld', GEMINI_API_KEY='')
    @patch('triage.services.ocr_service._find_tesseract_cmd', return_value=None)
    @patch('triage.services.ocr_service.requests.post')
    def test_ocr_space_engine_fallback_and_safe_failure(self, mock_post, _mock_tess):
        err_resp = MagicMock()
        err_resp.status_code = 200
        err_resp.json.return_value = {
            'OCRExitCode': 99,
            'IsErroredOnProcessing': True,
            'ErrorMessage': ['Engine 2 timeout'],
        }
        ok_resp = MagicMock()
        ok_resp.status_code = 200
        ok_resp.json.return_value = {
            'OCRExitCode': 1,
            'IsErroredOnProcessing': False,
            'ParsedResults': [{'ParsedText': 'BP 145/95 mmHg'}],
        }
        mock_post.side_effect = [err_resp, ok_resp]

        res = extract_text_from_image(_make_test_png_bytes(), content_type='image/png')
        self.assertEqual(res['engine'], 'ocr_space')
        self.assertEqual(res['text'], 'BP 145/95 mmHg')
        self.assertEqual(mock_post.call_count, 2)
        self.assertEqual(mock_post.call_args_list[1].kwargs['data']['OCREngine'], '1')

        # Network exception must never fabricate fake symptoms
        mock_post.side_effect = RuntimeError('Connection reset')
        fail_res = extract_text_from_image(_make_test_png_bytes(), content_type='image/png')
        self.assertEqual(fail_res['engine'], 'ocr_unavailable')
        self.assertEqual(fail_res['text'], '')

    def test_ocr_space_compresses_oversized_image(self):
        # Create a noisy high-resolution RGB image > OCR_SPACE_MAX_BYTES
        import os as _os

        raw_pixels = _os.urandom(1600 * 1200 * 3)
        big_img = Image.frombytes('RGB', (1600, 1200), raw_pixels)
        buf = io.BytesIO()
        big_img.save(buf, format='PNG')
        raw_png = buf.getvalue()
        self.assertGreater(len(raw_png), OCR_SPACE_MAX_BYTES)

        prepared = _prepare_payload_for_ocr_space(raw_png, 'image/png')
        self.assertIsNotNone(prepared)
        filename, payload_bytes, mime, filetype = prepared
        self.assertLessEqual(len(payload_bytes), OCR_SPACE_MAX_BYTES)
        self.assertEqual(mime, 'image/jpeg')
        self.assertEqual(filetype, 'JPG')
        self.assertTrue(filename.endswith('.jpg'))


class TriageProtectedWorkflowAndIsolationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.password = 'ClinicPass#2026'
        self.hospital_a = User.objects.create_user(
            email='hospitala@example.org',
            password=self.password,
            is_email_verified=True,
        )
        self.hospital_b = User.objects.create_user(
            email='hospitalb@example.org',
            password=self.password,
            is_email_verified=True,
        )
        self.unverified = User.objects.create_user(
            email='unverified@example.org',
            password=self.password,
            is_email_verified=False,
        )
        self.client = Client()

    def test_public_pages_and_route_protection(self):
        # Landing & Priority Queue Rules are public
        self.assertEqual(self.client.get('/').status_code, 200)
        rules_resp = self.client.get('/priority-rules/')
        self.assertEqual(rules_resp.status_code, 200)
        self.assertContains(rules_resp, 'Priority Queue Rules')
        self.assertNotContains(rules_resp, 'Gemini LLM')

        # Unauthenticated access to staff routes redirects to signin
        self.assertRedirects(self.client.get('/doctor/'), '/signin/?next=/doctor/', fetch_redirect_response=False)
        self.assertRedirects(self.client.get('/nurse/'), '/signin/?next=/nurse/', fetch_redirect_response=False)
        self.assertRedirects(self.client.get('/public/'), '/signin/?next=/public/', fetch_redirect_response=False)

        # Unauthenticated API returns 401
        self.assertEqual(self.client.get('/api/triage/queue').status_code, 401)
        self.assertEqual(self.client.post('/api/triage/upload', {}).status_code, 401)

        # Shareable public TV board token works without login
        tv_resp = self.client.get(f'/public/{self.hospital_a.public_queue_token}/')
        self.assertEqual(tv_resp.status_code, 200)

        # Unverified user cannot access doctor console
        self.client.force_login(self.unverified)
        self.assertRedirects(self.client.get('/doctor/'), '/verify-otp/', fetch_redirect_response=False)

    @patch('triage.views.calculate_triage_score')
    @patch('triage.views.extract_text_from_image')
    def test_upload_preemption_wait_time_tiebreaker_and_isolation(self, mock_ocr, mock_scorer):
        mock_ocr.return_value = {'text': 'Rx: Aspirin 325mg STAT', 'engine': 'local_ocr'}
        mock_scorer.side_effect = [
            {
                'triageScore': 50,
                'priorityLevel': 'Moderate',
                'clinicalReasoning': 'Earlier moderate fever.',
                'riskFactors': ['Fever'],
                'scoringEngine': 'Test Mock',
            },
            {
                'triageScore': 62,
                'priorityLevel': 'Moderate',
                'clinicalReasoning': 'Later moderate fever.',
                'riskFactors': ['Fever'],
                'scoringEngine': 'Test Mock',
            },
            {
                'triageScore': 92,
                'priorityLevel': 'Critical',
                'clinicalReasoning': 'Acute chest pain.',
                'riskFactors': ['Chest Pain'],
                'scoringEngine': 'Test Mock',
            },
        ]

        self.client.force_login(self.hospital_a)

        # 1. Earlier Moderate patient
        r1 = self.client.post('/api/triage/upload', {
            'patientName': 'Earlier Moderate',
            'heartRate': '102',
            'systolicBP': '135',
            'diastolicBP': '85',
            'temperatureF': '102.0',
        })
        self.assertEqual(r1.status_code, 201)
        earlier_id = r1.json()['data']['id']
        # Make created_at explicitly earlier
        PatientRecord.objects.filter(pk=earlier_id).update(
            created_at=timezone.now() - timedelta(minutes=25)
        )

        # 2. Later Moderate patient (higher numeric score inside Moderate, but arrived later)
        r2 = self.client.post('/api/triage/upload', {
            'patientName': 'Later Moderate',
            'heartRate': '108',
            'systolicBP': '140',
            'diastolicBP': '88',
            'temperatureF': '103.0',
        })
        self.assertEqual(r2.status_code, 201)

        # 3. Critical patient with uploaded image (preempts all Moderate patients)
        img_file = SimpleUploadedFile('rx.png', _make_test_png_bytes(), content_type='image/png')
        r3 = self.client.post('/api/triage/upload', {
            'patientName': 'Critical Patient',
            'heartRate': '140',
            'systolicBP': '195',
            'diastolicBP': '110',
            'temperatureF': '99.1',
            'recordImages': img_file,
        })
        self.assertEqual(r3.status_code, 201)
        self.assertEqual(r3.json()['data']['reportCount'], 1)

        # Verify order: Critical first, then Earlier Moderate (longer wait) ahead of Later Moderate
        q_resp = self.client.get('/api/triage/queue')
        names = [p['patientName'] for p in q_resp.json()['data']]
        self.assertEqual(names, ['Critical Patient', 'Earlier Moderate', 'Later Moderate'])

        # Public token endpoint exposes ONLY privacy-safe fields (no vitals/notes/documents)
        pub_resp = self.client.get(f'/api/triage/queue?token={self.hospital_a.public_queue_token}')
        self.assertEqual(pub_resp.status_code, 200)
        pub_first = pub_resp.json()['data'][0]
        self.assertNotIn('vitals', pub_first)
        self.assertNotIn('rawMedicalNotes', pub_first)
        self.assertNotIn('documents', pub_first)

        # Hospital B sees an empty queue and cannot modify Hospital A's patients
        self.client.force_login(self.hospital_b)
        b_queue = self.client.get('/api/triage/queue')
        self.assertEqual(b_queue.json()['count'], 0)

        cross_patch = self.client.patch(
            f'/api/triage/patients/{earlier_id}/status',
            data=json.dumps({'status': 'In Treatment'}),
            content_type='application/json',
        )
        self.assertEqual(cross_patch.status_code, 404)

    @patch('triage.views.calculate_triage_score')
    def test_seed_status_delete_and_clear(self, mock_scorer):
        mock_scorer.return_value = {
            'triageScore': 80,
            'priorityLevel': 'Critical',
            'clinicalReasoning': 'Seeded evaluation.',
            'riskFactors': ['Test factor'],
            'scoringEngine': 'Test Mock',
        }
        self.client.force_login(self.hospital_a)

        seed_resp = self.client.post('/api/triage/seed')
        self.assertEqual(seed_resp.status_code, 201)
        self.assertEqual(PatientRecord.objects.filter(hospital=self.hospital_a).count(), 3)

        first_id = seed_resp.json()['data'][0]['id']
        patch_resp = self.client.patch(
            f'/api/triage/patients/{first_id}/status',
            data=json.dumps({'status': 'In Treatment'}),
            content_type='application/json',
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.json()['data']['status'], 'In Treatment')

        del_resp = self.client.delete(f'/api/triage/patients/{first_id}')
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(PatientDocument.objects.count(), 0)

        clear_resp = self.client.delete('/api/triage/clear')
        self.assertEqual(clear_resp.status_code, 200)
        self.assertEqual(PatientRecord.objects.filter(hospital=self.hospital_a).count(), 0)

    def test_doctor_status_scoped_per_hospital(self):
        self.client.force_login(self.hospital_a)
        post_resp = self.client.post(
            '/api/triage/doctor-status',
            data=json.dumps({
                'inClinic': False,
                'reason': 'Emergency Ward Rounds',
                'expectedReturn': '15 minutes',
            }),
            content_type='application/json',
        )
        self.assertEqual(post_resp.status_code, 200)
        self.assertFalse(DoctorClinicStatus.get_for_hospital(self.hospital_a).in_clinic)
        self.assertTrue(DoctorClinicStatus.get_for_hospital(self.hospital_b).in_clinic)

    @patch('triage.views.calculate_triage_score')
    @patch('triage.views.generate_followup_mcqs')
    @patch('triage.views.extract_text_from_image')
    def test_followup_mcq_endpoint_caches_ocr_and_appends_answers(self, mock_ocr, mock_mcq, mock_scorer):
        mock_ocr.return_value = {'text': 'Rx Tab Nitroglycerin 0.4mg PRN', 'engine': 'ocr_space'}
        mock_mcq.return_value = {
            'clinicalSummary': 'Clarifying chest symptom onset.',
            'questions': [
                {
                    'id': 'q1',
                    'question': 'Does chest discomfort radiate to the jaw or left arm?',
                    'options': ['Yes, radiates', 'No radiation', 'Not sure'],
                }
            ],
            'engine': 'Google Gemini LLM (gemini-2.5-flash)',
        }
        mock_scorer.return_value = {
            'triageScore': 94,
            'priorityLevel': 'Critical',
            'clinicalReasoning': 'Radiating chest pain with hypertension.',
            'riskFactors': ['Chest Pain', 'Hypertensive Crisis'],
            'scoringEngine': 'Google Gemini LLM (gemini-2.5-flash)',
        }

        self.client.force_login(self.hospital_a)
        img_bytes = _make_test_png_bytes()
        img_file_1 = SimpleUploadedFile('rx.png', img_bytes, content_type='image/png')

        mcq_resp = self.client.post('/api/triage/follow-up-questions', {
            'patientName': 'Mohan Lal',
            'heartRate': '128',
            'systolicBP': '188',
            'diastolicBP': '106',
            'temperatureF': '98.8',
            'patientVerbalNotes': 'Chest tightness',
            'recordImages': img_file_1,
        })
        self.assertEqual(mcq_resp.status_code, 200)
        mcq_data = mcq_resp.json()
        self.assertTrue(mcq_data['success'])
        self.assertEqual(len(mcq_data['questions']), 1)
        self.assertIn('Nitroglycerin', mcq_data['ocrDetails']['transcript'])
        self.assertEqual(mock_ocr.call_count, 1)

        # Second call to /upload with same image bytes should reuse cached OCR (no duplicate OCR call)
        img_file_2 = SimpleUploadedFile('rx.png', img_bytes, content_type='image/png')
        upload_resp = self.client.post('/api/triage/upload', {
            'patientName': 'Mohan Lal',
            'heartRate': '128',
            'systolicBP': '188',
            'diastolicBP': '106',
            'temperatureF': '98.8',
            'patientVerbalNotes': 'Chest tightness',
            'followUpAnswers': json.dumps([
                {
                    'question': 'Does chest discomfort radiate to the jaw or left arm?',
                    'answer': 'Yes, radiates',
                }
            ]),
            'recordImages': img_file_2,
        })
        self.assertEqual(upload_resp.status_code, 201)
        self.assertEqual(mock_ocr.call_count, 1)
        saved_notes = upload_resp.json()['data']['rawMedicalNotes']
        self.assertIn('[AI FOLLOW-UP CLARIFICATION (MCQ)]:', saved_notes)
        self.assertIn('Yes, radiates', saved_notes)

    @override_settings(GEMINI_API_KEY='')
    def test_followup_mcq_fallback_generates_tailored_questions(self):
        result = generate_followup_mcqs(
            vitals={'heartRate': 118, 'systolicBP': 168, 'diastolicBP': 98, 'temperatureF': 102.8},
            medical_notes='High fever and chest discomfort',
        )
        self.assertGreaterEqual(len(result['questions']), 3)
        for q in result['questions']:
            self.assertTrue(q['question'])
            self.assertGreaterEqual(len(q['options']), 3)
