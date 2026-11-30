from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import Client, TestCase
from django.utils import timezone

from .models import DemoRequest, EmailOTP

User = get_user_model()


class AuthenticationFlowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()
        self.email = 'clinic@example.org'
        self.password = 'RuralClinic#2026'

    def _extract_otp_from_outbox(self):
        self.assertTrue(len(mail.outbox) > 0)
        body = mail.outbox[-1].body
        for token in body.split():
            if len(token) == 6 and token.isdigit():
                return token
        self.fail('Could not find 6-digit OTP in email body.')

    def test_signup_and_otp_verify_flow(self):
        resp = self.client.post(
            '/signup/',
            {
                'email': self.email,
                'password': self.password,
                'confirm_password': self.password,
            },
        )
        self.assertRedirects(resp, '/verify-otp/?sent=1', fetch_redirect_response=False)

        user = User.objects.get(email=self.email)
        self.assertFalse(user.is_email_verified)
        otp_code = self._extract_otp_from_outbox()

        verify_resp = self.client.post('/verify-otp/', {'otp_code': otp_code})
        self.assertRedirects(verify_resp, '/doctor/?verified=1', fetch_redirect_response=False)

        user.refresh_from_db()
        self.assertTrue(user.is_email_verified)

    def test_wrong_otp_and_max_attempts(self):
        user = User.objects.create_user(email=self.email, password=self.password, is_email_verified=False)
        EmailOTP.create_for_user(user, EmailOTP.PURPOSE_SIGNUP)

        session = self.client.session
        session['pending_verify_email'] = self.email
        session.save()

        for _ in range(4):
            resp = self.client.post('/verify-otp/', {'otp_code': '000000'})
            self.assertEqual(resp.status_code, 200)
            self.assertContains(resp, 'Incorrect code')

        resp5 = self.client.post('/verify-otp/', {'otp_code': '000000'})
        self.assertEqual(resp5.status_code, 200)
        self.assertContains(resp5, 'Maximum verification attempts')

        otp = EmailOTP.objects.filter(user=user, purpose=EmailOTP.PURPOSE_SIGNUP).first()
        self.assertTrue(otp.is_used)
        self.assertEqual(otp.attempts, 5)

    def test_expired_otp_rejected(self):
        user = User.objects.create_user(email=self.email, password=self.password, is_email_verified=False)
        otp, raw_code = EmailOTP.create_for_user(user, EmailOTP.PURPOSE_SIGNUP)
        otp.expires_at = timezone.now() - timedelta(minutes=1)
        otp.save(update_fields=['expires_at'])

        session = self.client.session
        session['pending_verify_email'] = self.email
        session.save()

        resp = self.client.post('/verify-otp/', {'otp_code': raw_code})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'expired')

    def test_resend_otp_invalidates_old_otp(self):
        user = User.objects.create_user(email=self.email, password=self.password, is_email_verified=False)
        old_otp, old_code = EmailOTP.create_for_user(user, EmailOTP.PURPOSE_SIGNUP)

        session = self.client.session
        session['pending_verify_email'] = self.email
        session.save()

        resend_resp = self.client.post('/verify-otp/resend/')
        self.assertEqual(resend_resp.status_code, 200)

        old_otp.refresh_from_db()
        self.assertTrue(old_otp.is_used)

        # Old code must fail
        fail_resp = self.client.post('/verify-otp/', {'otp_code': old_code})
        self.assertContains(fail_resp, 'Incorrect code')

        # New code from email must succeed
        new_code = self._extract_otp_from_outbox()
        ok_resp = self.client.post('/verify-otp/', {'otp_code': new_code})
        self.assertRedirects(ok_resp, '/doctor/?verified=1', fetch_redirect_response=False)

    def test_signin_verified_and_unverified_redirect(self):
        unverified = User.objects.create_user(email='unv@example.org', password=self.password, is_email_verified=False)
        EmailOTP.create_for_user(unverified, EmailOTP.PURPOSE_SIGNUP)

        resp_unv = self.client.post('/signin/', {'email': 'unv@example.org', 'password': self.password})
        self.assertRedirects(resp_unv, '/verify-otp/?sent=1', fetch_redirect_response=False)

        verified = User.objects.create_user(email=self.email, password=self.password, is_email_verified=True)
        resp_ok = self.client.post('/signin/', {'email': verified.email, 'password': self.password, 'remember_me': 'on'})
        self.assertRedirects(resp_ok, '/doctor/', fetch_redirect_response=False)

    def test_forgot_and_reset_password_flow_does_not_leak_email(self):
        User.objects.create_user(email=self.email, password=self.password, is_email_verified=True)

        # Unknown email gets exact same redirect and generic page text
        resp_unknown = self.client.post('/forgot-password/', {'email': 'nobody@example.org'})
        self.assertRedirects(resp_unknown, '/reset-otp/?sent=1', fetch_redirect_response=False)

        mail.outbox.clear()
        resp_known = self.client.post('/forgot-password/', {'email': self.email})
        self.assertRedirects(resp_known, '/reset-otp/?sent=1', fetch_redirect_response=False)
        reset_code = self._extract_otp_from_outbox()

        otp_resp = self.client.post('/reset-otp/', {'otp_code': reset_code})
        self.assertRedirects(otp_resp, '/reset-password/', fetch_redirect_response=False)

        new_pwd = 'UpdatedClinic#2026'
        reset_resp = self.client.post(
            '/reset-password/',
            {'new_password': new_pwd, 'confirm_password': new_pwd},
        )
        self.assertRedirects(reset_resp, '/signin/?reset=success', fetch_redirect_response=False)

        login_resp = self.client.post('/signin/', {'email': self.email, 'password': new_pwd})
        self.assertRedirects(login_resp, '/doctor/', fetch_redirect_response=False)

    def test_demo_request_endpoint(self):
        resp = self.client.post('/api/demo-request', {'email': 'phc@example.org'})
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(DemoRequest.objects.filter(email='phc@example.org').count(), 1)

    def test_dev_otp_never_shown_on_reset_otp(self):
        from unittest.mock import patch

        User.objects.create_user(email=self.email, password=self.password, is_email_verified=True)
        captured = []
        with self.settings(DEBUG=True, EMAIL_BACKEND='django.core.mail.backends.console.EmailBackend'):
            with patch('accounts.views.send_otp_email', side_effect=lambda u, code, p: captured.append(code)):
                self.client.post('/forgot-password/', {'email': self.email})
                reset_code = captured[0]
                resp = self.client.get('/reset-otp/')
                self.assertEqual(resp.status_code, 200)
                self.assertNotContains(resp, reset_code)
                self.assertNotContains(resp, 'id="dev-otp-code"')
