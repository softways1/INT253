from django.contrib import admin
from .models import DoctorClinicStatus, PatientDocument, PatientRecord


class PatientDocumentInline(admin.TabularInline):
    model = PatientDocument
    extra = 0
    fields = ('file_name', 'content_type', 'file_size', 'ocr_text')


@admin.register(PatientRecord)
class PatientRecordAdmin(admin.ModelAdmin):
    list_display = (
        'patient_name',
        'hospital',
        'triage_score',
        'priority_level',
        'status',
        'heart_rate',
        'systolic_bp',
        'diastolic_bp',
        'temperature_f',
        'created_at',
    )
    list_filter = ('priority_level', 'status', 'hospital')
    search_fields = ('patient_name', 'clinical_reasoning', 'patient_verbal_notes')
    ordering = ('created_at',)
    inlines = [PatientDocumentInline]


@admin.register(DoctorClinicStatus)
class DoctorClinicStatusAdmin(admin.ModelAdmin):
    list_display = ('hospital', 'in_clinic', 'reason', 'expected_return', 'updated_at')
