from functools import wraps
from urllib.parse import quote

from django.http import JsonResponse
from django.shortcuts import redirect


def verified_login_required(api=False):
    """
    Requires an authenticated user whose email has been verified via OTP.
    """
    def decorator(view_func):
        @wraps(view_func)
        def _wrapped(request, *args, **kwargs):
            user = getattr(request, 'user', None)
            if not user or not user.is_authenticated:
                if api:
                    return JsonResponse({'error': 'Authentication required.'}, status=401)
                next_url = quote(request.get_full_path(), safe='/')
                return redirect(f'/signin/?next={next_url}')

            if not getattr(user, 'is_email_verified', False):
                if api:
                    return JsonResponse({'error': 'Email verification required.'}, status=403)
                request.session['pending_verify_email'] = user.email
                return redirect('/verify-otp/')

            return view_func(request, *args, **kwargs)
        return _wrapped
    return decorator
