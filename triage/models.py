from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Case, IntegerField, Value, When


class PatientRecord(models.Model):
    PRIORITY_CHOICES = [
        ('Critical', 'Critical'),
        ('Moderate', 'Moderate'),
        ('Stable', 'Stable'),
    ]

    STATUS_CHOICES = [
        ('Waiting', 'Waiting'),
        ('In Treatment', 'In Treatment'),
        ('Discharged', 'Discharged'),
    ]

    hospital = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='patients',
    )
    patient_name = models.CharField(max_length=255)
    heart_rate = models.IntegerField()
    systolic_bp = models.IntegerField()
    diastolic_bp = models.IntegerField()
    temperature_f = models.FloatField()

    raw_medical_notes = models.TextField(blank=True, default='')
    patient_verbal_notes = models.TextField(blank=True, default='')
    report_count = models.IntegerField(default=0)

    triage_score = models.IntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    priority_level = models.CharField(
        max_length=20,
        choices=PRIORITY_CHOICES,
        default='Stable',
    )
    clinical_reasoning = models.TextField(blank=True, default='')
    risk_factors = models.JSONField(default=list, blank=True)
    scoring_engine = models.CharField(max_length=120, default='Clinical Priority Engine')

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='Waiting',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['hospital', 'status', 'created_at']),
        ]

    def __str__(self):
        return f'{self.patient_name} (Score {self.triage_score} - {self.status})'

    @classmethod
    def ordered_queue(cls, queryset):
        """
        Orders queue strictly by priority tier (Critical > Moderate > Stable),
        then by waiting time (longest-waiting / oldest created_at first),
        with higher triage_score breaking simultaneous ties.
        """
        return queryset.annotate(
            priority_rank=Case(
                When(priority_level='Critical', then=Value(0)),
                When(priority_level='Moderate', then=Value(1)),
                default=Value(2),
                output_field=IntegerField(),
            )
        ).order_by('priority_rank', 'created_at', '-triage_score')

    @property
    def token_code(self):
        return f'PT-{100 + (self.pk or 0)}'

    def to_dict(self):
        return {
            '_id': str(self.pk),
            'id': self.pk,
            'tokenCode': self.token_code,
            'patientName': self.patient_name,
            'vitals': {
                'heartRate': self.heart_rate,
                'systolicBP': self.systolic_bp,
                'diastolicBP': self.diastolic_bp,
                'temperatureF': self.temperature_f,
            },
            'rawMedicalNotes': self.raw_medical_notes,
            'patientVerbalNotes': self.patient_verbal_notes,
            'reportCount': self.report_count,
            'documents': [doc.to_dict() for doc in self.documents.all()],
            'triageScore': self.triage_score,
            'priorityLevel': self.priority_level,
            'clinicalReasoning': self.clinical_reasoning,
            'riskFactors': self.risk_factors if isinstance(self.risk_factors, list) else [],
            'scoringEngine': self.scoring_engine,
            'status': self.status,
            'createdAt': self.created_at.isoformat() if self.created_at else None,
            'updatedAt': self.updated_at.isoformat() if self.updated_at else None,
        }

    def to_public_dict(self):
        """Privacy-preserving payload for public waiting-room boards."""
        return {
            '_id': str(self.pk),
            'id': self.pk,
            'tokenCode': self.token_code,
            'patientName': self.patient_name,
            'triageScore': self.triage_score,
            'priorityLevel': self.priority_level,
            'status': self.status,
            'createdAt': self.created_at.isoformat() if self.created_at else None,
            'updatedAt': self.updated_at.isoformat() if self.updated_at else None,
        }


class PatientDocument(models.Model):
    patient = models.ForeignKey(
        PatientRecord,
        related_name='documents',
        on_delete=models.CASCADE,
    )
    file_name = models.CharField(max_length=255, blank=True, default='')
    content_type = models.CharField(max_length=100, blank=True, default='')
    data_url = models.TextField(blank=True, default='')
    ocr_text = models.TextField(blank=True, default='')
    file_size = models.CharField(max_length=64, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f'{self.file_name} ({self.patient.patient_name})'

    def to_dict(self):
        return {
            'fileName': self.file_name,
            'contentType': self.content_type,
            'dataUrl': self.data_url,
            'ocrText': self.ocr_text,
            'fileSize': self.file_size,
        }


class DoctorClinicStatus(models.Model):
    hospital = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='clinic_status',
    )
    in_clinic = models.BooleanField(default=True)
    reason = models.CharField(max_length=255, blank=True, default='')
    expected_return = models.CharField(max_length=120, blank=True, default='')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Doctor Clinic Status'
        verbose_name_plural = 'Doctor Clinic Statuses'

    @classmethod
    def get_for_hospital(cls, hospital):
        obj, _ = cls.objects.get_or_create(
            hospital=hospital,
            defaults={'in_clinic': True, 'reason': '', 'expected_return': ''},
        )
        return obj

    def to_dict(self):
        return {
            'inClinic': self.in_clinic,
            'reason': self.reason,
            'expectedReturn': self.expected_return,
            'updatedAt': self.updated_at.isoformat() if self.updated_at else None,
        }
