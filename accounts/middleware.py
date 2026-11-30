from django.shortcuts import redirect


class VerifiedAdminMiddleware:
    """Ensure Django /admin/ routes are accessible only to verified accounts."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith('/admin/'):
            user = getattr(request, 'user', None)
            if user and user.is_authenticated and not getattr(user, 'is_email_verified', False):
                request.session['pending_verify_email'] = user.email
                return redirect('/verify-otp/')
        return self.get_response(request)
