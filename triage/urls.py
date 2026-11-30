from django.urls import path
from . import views

urlpatterns = [
    # Public & App UI routes
    path('', views.landing_view, name='landing'),
    path('priority-rules/', views.priority_rules_view, name='priority_rules'),
    path('public/', views.public_queue_view, name='public_queue'),
    path('public/<str:token>/', views.public_queue_view, name='public_queue_token'),
    path('nurse/', views.nurse_station_view, name='nurse_station'),
    path('doctor/', views.doctor_console_view, name='doctor_console'),

    # REST API routes
    path('api/health', views.health_check, name='api_health'),
    path('api/triage/follow-up-questions', views.generate_follow_up_questions, name='api_follow_up_questions'),
    path('api/triage/upload', views.upload_patient_record, name='api_upload'),
    path('api/triage/queue', views.get_queue, name='api_queue'),
    path('api/triage/patients', views.get_queue, name='api_patients'),
    path('api/triage/patients/<int:patient_id>/status', views.update_patient_status, name='api_patient_status'),
    path('api/triage/patients/<int:patient_id>', views.delete_patient, name='api_patient_delete'),
    path('api/triage/clear', views.clear_all_patients, name='api_clear'),
    path('api/triage/seed', views.seed_demo_patients, name='api_seed'),
    path('api/triage/doctor-status', views.doctor_status_view, name='api_doctor_status'),
]
