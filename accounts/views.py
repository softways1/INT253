import json
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_http_methods

from .models import DemoRequest, EmailOTP
from teletriage_project.react_helpers import build_react_props, is_react_client, render_react_app
from .services import (
    check_rate_limit,
    clear_rate_limit,
    get_client_ip,
    get_otp_cooldown_remaining,
    send_otp_email,
    set_otp_cooldown,
)

User = get_user_model()


def _is_console_dev_email():
    backend = (getattr(settings, 'EMAIL_BACKEND', '') or '').lower()
    return bool(getattr(settings, 'DEBUG', False) and 'console' in backend)


def _mask_email(email):
    if '@' not in (email or ''):
        return email
    local, domain = email.split('@', 1)
    if len(local) <= 2:
        masked_local = local[0] + '*'
    else:
        masked_local = local[:2] + '*' * min(len(local) - 2, 5)
    return f'{masked_local}@{domain}'


def _extract_otp_code(request):
    code = (request.POST.get('otp_code') or '').strip()
    if code:
        return code
    digits = [(request.POST.get(f'digit_{i}') or '').strip() for i in range(6)]
    return ''.join(digits)


@require_http_methods(['GET', 'POST'])
def signup_view(request):
    if request.user.is_authenticated and getattr(request.user, 'is_email_verified', False):
        if is_react_client(request):
            return JsonResponse({'ok': True, 'redirectTo': '/doctor/', 'props': build_react_props(request, 'doctor')})
        return redirect('/doctor/')

    errors = {}
    email_val = ''

    if request.method == 'POST':
        email_val = (request.POST.get('email') or '').strip().lower()
        password = request.POST.get('password') or ''
        confirm_password = request.POST.get('confirm_password') or ''

        ip = get_client_ip(request)
        allowed, retry_after = check_rate_limit(f'signup:{ip}', max_attempts=10, window_seconds=300)
        if not allowed:
            errors['general'] = f'Too many sign-up attempts. Please try again in {retry_after} seconds.'
        else:
            try:
                validate_email(email_val)
            except ValidationError:
                errors['email'] = 'Please enter a valid clinic email address.'

            if not password:
                errors['password'] = 'Please create a password.'
            elif password != confirm_password:
                errors['confirm_password'] = 'Passwords do not match.'

            if not errors:
                existing = User.objects.filter(email=email_val).first()
                if existing and existing.is_email_verified:
                    errors['email'] = 'An account with this email already exists. Please sign in.'
                else:
                    candidate_user = existing or User(email=email_val)
                    try:
                        validate_password(password, user=candidate_user)
                    except ValidationError as exc:
                        errors['password'] = ' '.join(exc.messages)

                    if not errors:
                        if existing:
                            user = existing
                            user.set_password(password)
                            user.is_email_verified = False
                            user.save()
                        else:
                            user = User.objects.create_user(
                                email=email_val,
                                password=password,
                                is_email_verified=False,
                            )

                        _, raw_code = EmailOTP.create_for_user(user, EmailOTP.PURPOSE_SIGNUP)
                        set_otp_cooldown(user.email, EmailOTP.PURPOSE_SIGNUP, seconds=60)
                        try:
                            send_otp_email(user, raw_code, EmailOTP.PURPOSE_SIGNUP)
                        except Exception:
                            errors['general'] = (
                                'Could not send verification email. '
                                'Please verify your SMTP settings in .env and try again.'
                            )
                            if is_react_client(request):
                                return JsonResponse({'ok': False, 'errors': errors, 'email': email_val}, status=400)
                            return render_react_app(
                                request,
                                'signup',
                                'Create Clinic Account | Rural Health Tele-Triage',
                                extra={'errors': errors, 'email': email_val},
                            )

                        request.session['pending_verify_email'] = user.email
                        if _is_console_dev_email():
                            request.session['dev_signup_otp'] = raw_code
                        else:
                            request.session.pop('dev_signup_otp', None)
                        if is_react_client(request):
                            return JsonResponse({'ok': True, 'redirectTo': '/verify-otp/?sent=1'})
                        return redirect('/verify-otp/?sent=1')

        if is_react_client(request):
            return JsonResponse({'ok': False, 'errors': errors, 'email': email_val}, status=400)

    return render_react_app(
        request,
        'signup',
        'Create Clinic Account | Rural Health Tele-Triage',
        extra={'errors': errors, 'email': email_val},
    )


@require_http_methods(['GET', 'POST'])
def verify_otp_view(request):
    pending_email = request.session.get('pending_verify_email')
    if not pending_email and request.user.is_authenticated and not request.user.is_email_verified:
        pending_email = request.user.email
        request.session['pending_verify_email'] = pending_email

    if not pending_email:
        if is_react_client(request):
            return JsonResponse({'ok': False, 'redirectTo': '/signup/'})
        return redirect('/signup/')

    user = User.objects.filter(email=pending_email).first()
    if not user:
        request.session.pop('pending_verify_email', None)
        if is_react_client(request):
            return JsonResponse({'ok': False, 'redirectTo': '/signup/'})
        return redirect('/signup/')

    if user.is_email_verified:
        login(request, user)
        request.session.pop('pending_verify_email', None)
        if is_react_client(request):
            return JsonResponse({'ok': True, 'redirectTo': '/doctor/', 'props': build_react_props(request, 'doctor')})
        return redirect('/doctor/')

    error_msg = ''
    latest_otp = EmailOTP.objects.filter(user=user, purpose=EmailOTP.PURPOSE_SIGNUP).first()

    if request.method == 'POST':
        raw_code = _extract_otp_code(request)
        if len(raw_code) != 6 or not raw_code.isdigit():
            error_msg = 'Please enter all 6 digits of your verification code.'
        elif not latest_otp:
            error_msg = 'No active verification code found. Please request a new code.'
        else:
            ok, _, msg = latest_otp.verify_code(raw_code)
            if ok:
                user.is_email_verified = True
                user.save(update_fields=['is_email_verified'])
                request.session.pop('pending_verify_email', None)
                request.session.pop('dev_signup_otp', None)
                login(request, user)
                if is_react_client(request):
                    return JsonResponse({
                        'ok': True,
                        'redirectTo': '/doctor/?verified=1',
                        'props': build_react_props(request, 'doctor', extra={'verifiedToast': True}),
                    })
                return redirect('/doctor/?verified=1')
            error_msg = msg

    expires_in = 0
    attempts_left = EmailOTP.MAX_ATTEMPTS
    if latest_otp and not latest_otp.is_used:
        expires_in = max(0, int((latest_otp.expires_at - timezone.now()).total_seconds()))
        attempts_left = max(0, EmailOTP.MAX_ATTEMPTS - latest_otp.attempts)

    cooldown = get_otp_cooldown_remaining(user.email, EmailOTP.PURPOSE_SIGNUP)
    is_console_dev = _is_console_dev_email()
    dev_otp_code = request.session.get('dev_signup_otp', '') if is_console_dev else ''

    otp_extra = {
        'purpose': EmailOTP.PURPOSE_SIGNUP,
        'pageTitle': 'Verify your email',
        'subtitle': f'We sent a 6-digit verification code to {_mask_email(user.email)}.',
        'formAction': '/verify-otp/',
        'resendUrl': '/verify-otp/resend/',
        'backUrl': '/signin/',
        'backLabel': 'Back to Sign In',
        'maskedEmail': _mask_email(user.email),
        'error': error_msg,
        'expiresIn': expires_in,
        'cooldown': cooldown,
        'attemptsLeft': attempts_left,
        'sentNotice': request.GET.get('sent') == '1',
        'isConsoleDev': is_console_dev,
        'devOtpCode': dev_otp_code,
    }
    if request.method == 'POST' and is_react_client(request):
        return JsonResponse({'ok': False, 'error': error_msg, 'props': build_react_props(request, 'verify_otp', extra=otp_extra)}, status=400)

    return render_react_app(
        request,
        'verify_otp',
        f"Verify your email | Rural Health Tele-Triage",
        extra=otp_extra,
    )


@require_http_methods(['POST'])
def resend_otp_view(request, purpose):
    if purpose not in (EmailOTP.PURPOSE_SIGNUP, EmailOTP.PURPOSE_RESET):
        return JsonResponse({'error': 'Invalid OTP purpose.'}, status=400)

    session_key = 'pending_verify_email' if purpose == EmailOTP.PURPOSE_SIGNUP else 'pending_reset_email'
    email = (request.session.get(session_key) or '').strip().lower()
    if not email:
        return JsonResponse({'error': 'Session expired. Please start again.'}, status=400)

    ip = get_client_ip(request)
    allowed, retry_after = check_rate_limit(f'otp_resend:{purpose}:{email}:{ip}', max_attempts=5, window_seconds=900)
    if not allowed:
        return JsonResponse(
            {'error': f'Too many code requests. Wait {retry_after} seconds before trying again.', 'retryAfter': retry_after},
            status=429,
        )

    cooldown = get_otp_cooldown_remaining(email, purpose)
    if cooldown > 0:
        return JsonResponse(
            {'error': f'Please wait {cooldown}s before requesting another code.', 'cooldown': cooldown},
            status=429,
        )

    user = User.objects.filter(email=email).first()
    dev_otp = ''
    if user:
        _, raw_code = EmailOTP.create_for_user(user, purpose)
        try:
            send_otp_email(user, raw_code, purpose)
        except Exception:
            return JsonResponse(
                {'error': 'Could not send email. Please check SMTP configuration in .env.'},
                status=500,
            )
        if purpose == EmailOTP.PURPOSE_SIGNUP and _is_console_dev_email():
            request.session['dev_signup_otp'] = raw_code
            dev_otp = raw_code

    set_otp_cooldown(email, purpose, seconds=60)
    payload = {
        'success': True,
        'message': 'A new 6-digit code has been sent.',
        'cooldown': 60,
        'expiresIn': EmailOTP.TTL_MINUTES * 60,
    }
    if dev_otp:
        payload['devOtp'] = dev_otp
    return JsonResponse(payload)


@require_http_methods(['GET', 'POST'])
def signin_view(request):
    if request.user.is_authenticated and getattr(request.user, 'is_email_verified', False):
        if is_react_client(request):
            return JsonResponse({'ok': True, 'redirectTo': '/doctor/', 'props': build_react_props(request, 'doctor')})
        return redirect('/doctor/')

    error_msg = ''
    email_val = ''
    remember_me = True
    next_url = request.GET.get('next') or request.POST.get('next') or '/doctor/'

    if request.method == 'POST':
        email_val = (request.POST.get('email') or '').strip().lower()
        password = request.POST.get('password') or ''
        remember_me = request.POST.get('remember_me') == 'on'

        ip = get_client_ip(request)
        rate_key = f'login_fail:{email_val}:{ip}'
        allowed, retry_after = check_rate_limit(rate_key, max_attempts=6, window_seconds=300)
        if not allowed:
            error_msg = f'Too many sign-in attempts. Please wait {retry_after} seconds and try again.'
        elif not email_val or not password:
            error_msg = 'Please enter both your email address and password.'
        else:
            user = authenticate(request, email=email_val, password=password)
            if user is None:
                error_msg = 'Invalid email or password.'
            elif not user.is_active:
                error_msg = 'This clinic account is currently inactive.'
            elif not user.is_email_verified:
                clear_rate_limit(rate_key)
                request.session['pending_verify_email'] = user.email
                cooldown = get_otp_cooldown_remaining(user.email, EmailOTP.PURPOSE_SIGNUP)
                active_otp = EmailOTP.objects.filter(
                    user=user,
                    purpose=EmailOTP.PURPOSE_SIGNUP,
                    is_used=False,
                    expires_at__gt=timezone.now(),
                ).first()
                if not active_otp and cooldown == 0:
                    _, raw_code = EmailOTP.create_for_user(user, EmailOTP.PURPOSE_SIGNUP)
                    set_otp_cooldown(user.email, EmailOTP.PURPOSE_SIGNUP, seconds=60)
                    try:
                        send_otp_email(user, raw_code, EmailOTP.PURPOSE_SIGNUP)
                    except Exception:
                        pass
                    if _is_console_dev_email():
                        request.session['dev_signup_otp'] = raw_code
                if is_react_client(request):
                    return JsonResponse({'ok': True, 'redirectTo': '/verify-otp/?sent=1'})
                return redirect('/verify-otp/?sent=1')
            else:
                clear_rate_limit(rate_key)
                login(request, user)
                if remember_me:
                    request.session.set_expiry(14 * 24 * 60 * 60)
                else:
                    request.session.set_expiry(0)

                if not url_has_allowed_host_and_scheme(next_url, allowed_hosts={request.get_host()}):
                    next_url = '/doctor/'
                if is_react_client(request):
                    return JsonResponse({
                        'ok': True,
                        'redirectTo': next_url,
                        'props': build_react_props(request, 'doctor'),
                    })
                return redirect(next_url)

        if is_react_client(request):
            return JsonResponse({'ok': False, 'error': error_msg}, status=400)

    success_toast = ''
    if request.GET.get('reset') == 'success':
        success_toast = 'Password updated successfully. Sign in with your new password.'

    return render_react_app(
        request,
        'signin',
        'Sign In | Rural Health Tele-Triage',
        extra={
            'error': error_msg,
            'email': email_val,
            'rememberMe': remember_me,
            'nextUrl': next_url,
            'successToast': success_toast,
        },
    )


@require_http_methods(['GET', 'POST'])
def logout_view(request):
    logout(request)
    if is_react_client(request):
        return JsonResponse({'ok': True, 'redirectTo': '/?logged_out=1'})
    return redirect('/?logged_out=1')


@require_http_methods(['GET', 'POST'])
def forgot_password_view(request):
    error_msg = ''
    email_val = ''

    if request.method == 'POST':
        email_val = (request.POST.get('email') or '').strip().lower()
        ip = get_client_ip(request)
        allowed, retry_after = check_rate_limit(f'forgot_pw:{ip}', max_attempts=8, window_seconds=300)

        if not allowed:
            error_msg = f'Too many reset requests. Please try again in {retry_after} seconds.'
        else:
            try:
                validate_email(email_val)
            except ValidationError:
                error_msg = 'Please enter a valid email address.'

        if not error_msg:
            user = User.objects.filter(email=email_val, is_active=True).first()
            if user:
                _, raw_code = EmailOTP.create_for_user(user, EmailOTP.PURPOSE_RESET)
                set_otp_cooldown(user.email, EmailOTP.PURPOSE_RESET, seconds=60)
                send_otp_email(user, raw_code, EmailOTP.PURPOSE_RESET)
            else:
                set_otp_cooldown(email_val, EmailOTP.PURPOSE_RESET, seconds=60)

            request.session['pending_reset_email'] = email_val
            if is_react_client(request):
                return JsonResponse({'ok': True, 'redirectTo': '/reset-otp/?sent=1'})
            return redirect('/reset-otp/?sent=1')

        if is_react_client(request):
            return JsonResponse({'ok': False, 'error': error_msg}, status=400)

    return render_react_app(
        request,
        'forgot_password',
        'Forgot Password | Rural Health Tele-Triage',
        extra={
            'error': error_msg,
            'email': email_val,
        },
    )


@require_http_methods(['GET', 'POST'])
def reset_otp_view(request):
    pending_email = request.session.get('pending_reset_email')
    if not pending_email:
        if is_react_client(request):
            return JsonResponse({'ok': False, 'redirectTo': '/forgot-password/'})
        return redirect('/forgot-password/')

    user = User.objects.filter(email=pending_email).first()
    latest_otp = (
        EmailOTP.objects.filter(user=user, purpose=EmailOTP.PURPOSE_RESET).first()
        if user
        else None
    )
    error_msg = ''

    if request.method == 'POST':
        raw_code = _extract_otp_code(request)
        if len(raw_code) != 6 or not raw_code.isdigit():
            error_msg = 'Please enter all 6 digits of your reset code.'
        elif not user or not latest_otp:
            error_msg = 'Incorrect or expired verification code. Please check your email or request a new code.'
        else:
            ok, _, msg = latest_otp.verify_code(raw_code)
            if ok:
                request.session.pop('pending_reset_email', None)
                request.session['reset_verified_user_id'] = user.pk
                request.session['reset_verified_at'] = timezone.now().timestamp()
                if is_react_client(request):
                    return JsonResponse({
                        'ok': True,
                        'redirectTo': '/reset-password/',
                        'props': build_react_props(request, 'reset_password', extra={'maskedEmail': _mask_email(user.email)}),
                    })
                return redirect('/reset-password/')
            error_msg = msg

    expires_in = 0
    attempts_left = EmailOTP.MAX_ATTEMPTS
    if latest_otp and not latest_otp.is_used:
        expires_in = max(0, int((latest_otp.expires_at - timezone.now()).total_seconds()))
        attempts_left = max(0, EmailOTP.MAX_ATTEMPTS - latest_otp.attempts)
    elif not user:
        expires_in = EmailOTP.TTL_MINUTES * 60

    cooldown = get_otp_cooldown_remaining(pending_email, EmailOTP.PURPOSE_RESET)

    otp_extra = {
        'purpose': EmailOTP.PURPOSE_RESET,
        'pageTitle': 'Enter reset code',
        'subtitle': (
            f'If an account exists for {_mask_email(pending_email)}, '
            'a 6-digit password reset code has been sent.'
        ),
        'formAction': '/reset-otp/',
        'resendUrl': '/reset-otp/resend/',
        'backUrl': '/forgot-password/',
        'backLabel': 'Use a different email',
        'maskedEmail': _mask_email(pending_email),
        'error': error_msg,
        'expiresIn': expires_in,
        'cooldown': cooldown,
        'attemptsLeft': attempts_left,
        'sentNotice': request.GET.get('sent') == '1',
        'isConsoleDev': _is_console_dev_email(),
        'devOtpCode': '',
    }
    if request.method == 'POST' and is_react_client(request):
        return JsonResponse({'ok': False, 'error': error_msg, 'props': build_react_props(request, 'reset_otp', extra=otp_extra)}, status=400)

    return render_react_app(
        request,
        'reset_otp',
        'Enter reset code | Rural Health Tele-Triage',
        extra=otp_extra,
    )


@require_http_methods(['GET', 'POST'])
def reset_password_view(request):
    user_id = request.session.get('reset_verified_user_id')
    verified_at = request.session.get('reset_verified_at', 0)

    if not user_id or (timezone.now().timestamp() - float(verified_at)) > 600:
        request.session.pop('reset_verified_user_id', None)
        request.session.pop('reset_verified_at', None)
        if is_react_client(request):
            return JsonResponse({'ok': False, 'redirectTo': '/forgot-password/'}, status=400)
        return redirect('/forgot-password/')

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if not user:
        if is_react_client(request):
            return JsonResponse({'ok': False, 'redirectTo': '/forgot-password/'}, status=400)
        return redirect('/forgot-password/')

    errors = {}
    if request.method == 'POST':
        new_password = request.POST.get('new_password') or ''
        confirm_password = request.POST.get('confirm_password') or ''

        if not new_password:
            errors['new_password'] = 'Please enter a new password.'
        elif new_password != confirm_password:
            errors['confirm_password'] = 'Passwords do not match.'
        else:
            try:
                validate_password(new_password, user=user)
            except ValidationError as exc:
                errors['new_password'] = ' '.join(exc.messages)

        if not errors:
            user.set_password(new_password)
            if not user.is_email_verified:
                user.is_email_verified = True
                user.save(update_fields=['password', 'is_email_verified'])
            else:
                user.save(update_fields=['password'])

            request.session.pop('reset_verified_user_id', None)
            request.session.pop('reset_verified_at', None)
            if is_react_client(request):
                return JsonResponse({'ok': True, 'redirectTo': '/signin/?reset=success'})
            return redirect('/signin/?reset=success')

        if is_react_client(request):
            return JsonResponse({'ok': False, 'errors': errors}, status=400)

    return render_react_app(
        request,
        'reset_password',
        'Reset Password | Rural Health Tele-Triage',
        extra={
            'errors': errors,
            'maskedEmail': _mask_email(user.email),
        },
    )


@require_http_methods(['GET'])
def session_status_api(request):
    return JsonResponse(build_react_props(request, 'session'))


@require_http_methods(['POST'])
def demo_request_api(request):
    try:
        data = json.loads(request.body.decode('utf-8')) if 'application/json' in (request.content_type or '') else request.POST
    except (json.JSONDecodeError, UnicodeDecodeError):
        data = {}

    email = (data.get('email') or '').strip().lower()
    try:
        validate_email(email)
    except ValidationError:
        return JsonResponse({'error': 'Please enter a valid work or clinic email address.'}, status=400)

    DemoRequest.objects.create(email=email)
    return JsonResponse({
        'success': True,
        'message': f'Demo request received for {email}. Check your inbox shortly.',
    }, status=201)
