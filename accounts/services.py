import time
from django.conf import settings
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string


def get_client_ip(request):
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '0.0.0.0')


def check_rate_limit(key, max_attempts, window_seconds):
    """
    Fixed-window rate limiter backed by Django cache.
    Returns (allowed: bool, retry_after_seconds: int).
    """
    now = time.time()
    entry = cache.get(key)
    if not entry or entry.get('reset_at', 0) <= now:
        cache.set(key, {'count': 1, 'reset_at': now + window_seconds}, timeout=window_seconds)
        return True, 0

    if entry['count'] >= max_attempts:
        retry_after = max(1, int(entry['reset_at'] - now))
        return False, retry_after

    entry['count'] += 1
    ttl = max(1, int(entry['reset_at'] - now))
    cache.set(key, entry, timeout=ttl)
    return True, 0


def clear_rate_limit(key):
    cache.delete(key)


def get_otp_cooldown_remaining(email, purpose):
    key = f'otp_cooldown:{purpose}:{email.lower()}'
    expires_ts = cache.get(key)
    if not expires_ts:
        return 0
    remaining = int(expires_ts - time.time())
    return max(0, remaining)


def set_otp_cooldown(email, purpose, seconds=60):
    key = f'otp_cooldown:{purpose}:{email.lower()}'
    cache.set(key, time.time() + seconds, timeout=seconds)


def send_otp_email(user, raw_code, purpose):
    if purpose == 'reset':
        subject = 'Reset your Rural Health Tele-Triage password'
        heading = 'Password Reset Verification'
        intro = 'Use the 6-digit verification code below to reset your clinic account password.'
    else:
        subject = 'Verify your Rural Health Tele-Triage account'
        heading = 'Verify Your Clinic Email'
        intro = 'Welcome to Rural Health Tele-Triage. Enter this 6-digit code to verify your hospital account.'

    context = {
        'user': user,
        'otp_code': raw_code,
        'heading': heading,
        'intro': intro,
        'expires_minutes': 5,
    }
    html_body = render_to_string('accounts/emails/otp_email.html', context)
    text_body = (
        f'{heading}\n\n'
        f'{intro}\n\n'
        f'Your verification code: {raw_code}\n'
        f'This code expires in 5 minutes. Do not share it with anyone.\n'
    )

    if settings.DEBUG:
        print(
            f'\n[RuralHealth OTP] purpose={purpose} email={user.email} code={raw_code}\n',
            flush=True,
        )

    msg = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    msg.attach_alternative(html_body, 'text/html')
    msg.send(fail_silently=False)
