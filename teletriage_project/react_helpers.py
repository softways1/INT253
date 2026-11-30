from django.http import JsonResponse
from django.shortcuts import render
from django.middleware.csrf import get_token


def is_react_client(request):
    return request.headers.get('X-React-Client') == '1'


def build_react_props(request, page, extra=None):
    from triage.models import DoctorClinicStatus

    user = getattr(request, 'user', None)
    is_verified = bool(
        user and user.is_authenticated and getattr(user, 'is_email_verified', False)
    )
    doctor_status = (
        DoctorClinicStatus.get_for_hospital(user).to_dict()
        if is_verified
        else {'inClinic': True, 'reason': '', 'expectedReturn': ''}
    )
    props = {
        'page': page,
        'isAuthenticatedVerified': is_verified,
        'user': (
            {
                'email': user.email,
                'displayHospitalName': user.display_hospital_name,
                'publicQueueToken': user.public_queue_token,
            }
            if is_verified
            else None
        ),
        'doctorStatus': doctor_status,
    }
    if extra:
        props.update(extra)
    return props


def render_react_app(request, page, page_title, extra=None, status=200):
    # Ensure CSRF cookie is present on any React entry load
    get_token(request)
    props = build_react_props(request, page, extra=extra)
    if is_react_client(request):
        return JsonResponse({'props': props, 'title': page_title}, status=status)
    return render(
        request,
        'react_app.html',
        {
            'page_title': page_title,
            'app_props': props,
        },
        status=status,
    )
