from django.urls import path
from . import views

urlpatterns = [
    path('signup/', views.signup_view, name='signup'),
    path('verify-otp/', views.verify_otp_view, name='verify_otp'),
    path('verify-otp/resend/', views.resend_otp_view, {'purpose': 'signup'}, name='resend_signup_otp'),
    path('signin/', views.signin_view, name='signin'),
    path('logout/', views.logout_view, name='logout'),
    path('forgot-password/', views.forgot_password_view, name='forgot_password'),
    path('reset-otp/', views.reset_otp_view, name='reset_otp'),
    path('reset-otp/resend/', views.resend_otp_view, {'purpose': 'reset'}, name='resend_reset_otp'),
    path('reset-password/', views.reset_password_view, name='reset_password'),
    path('api/auth/session', views.session_status_api, name='api_auth_session'),
    path('api/demo-request', views.demo_request_api, name='api_demo_request'),
]
