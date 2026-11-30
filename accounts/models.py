import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils import timezone


def generate_public_queue_token():
    return secrets.token_urlsafe(12)


class HospitalUserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        extra_fields.setdefault('is_email_verified', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_email_verified', True)
        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')
        return self._create_user(email, password, **extra_fields)


class HospitalUser(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True, max_length=254)
    hospital_name = models.CharField(max_length=160, blank=True, default='')
    public_queue_token = models.CharField(
        max_length=32,
        unique=True,
        default=generate_public_queue_token,
    )
    is_email_verified = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = HospitalUserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = 'Hospital Account'
        verbose_name_plural = 'Hospital Accounts'

    def __str__(self):
        return self.email

    @property
    def display_hospital_name(self):
        if self.hospital_name and self.hospital_name.strip():
            return self.hospital_name.strip()
        local_part = self.email.split('@')[0].replace('.', ' ').replace('_', ' ').title()
        lower = local_part.lower()
        if any(word in lower for word in ('clinic', 'hospital', 'phc', 'center', 'centre')):
            return local_part
        return f'{local_part} Clinic'


class EmailOTP(models.Model):
    PURPOSE_SIGNUP = 'signup'
    PURPOSE_RESET = 'reset'
    PURPOSE_CHOICES = [
        (PURPOSE_SIGNUP, 'Signup Verification'),
        (PURPOSE_RESET, 'Password Reset'),
    ]

    MAX_ATTEMPTS = 5
    TTL_MINUTES = 5

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='otps',
    )
    code_hash = models.CharField(max_length=128)
    purpose = models.CharField(max_length=16, choices=PURPOSE_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    is_used = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'purpose', 'is_used']),
        ]

    def __str__(self):
        return f'OTP({self.user.email}, {self.purpose}, used={self.is_used})'

    @classmethod
    def create_for_user(cls, user, purpose, ttl_minutes=TTL_MINUTES):
        # Invalidate all prior active OTPs for this user and purpose
        cls.objects.filter(user=user, purpose=purpose, is_used=False).update(is_used=True)

        raw_code = f'{secrets.randbelow(1_000_000):06d}'
        otp = cls.objects.create(
            user=user,
            code_hash=make_password(raw_code),
            purpose=purpose,
            expires_at=timezone.now() + timedelta(minutes=ttl_minutes),
        )
        return otp, raw_code

    def verify_code(self, raw_code):
        if self.is_used:
            return False, 'used', 'This verification code has already been used or replaced. Please request a new one.'
        if timezone.now() > self.expires_at:
            self.is_used = True
            self.save(update_fields=['is_used'])
            return False, 'expired', 'This verification code has expired. Please request a new code.'
        if self.attempts >= self.MAX_ATTEMPTS:
            self.is_used = True
            self.save(update_fields=['is_used'])
            return False, 'max_attempts', 'Maximum verification attempts reached. Please request a new code.'

        clean_code = (raw_code or '').strip()
        if check_password(clean_code, self.code_hash):
            self.is_used = True
            self.save(update_fields=['is_used'])
            return True, 'ok', 'Verification successful.'

        self.attempts += 1
        fields_to_update = ['attempts']
        if self.attempts >= self.MAX_ATTEMPTS:
            self.is_used = True
            fields_to_update.append('is_used')
            self.save(update_fields=fields_to_update)
            return False, 'max_attempts', 'Maximum verification attempts (5) reached. Please request a new code.'

        self.save(update_fields=fields_to_update)
        remaining = self.MAX_ATTEMPTS - self.attempts
        return False, 'invalid', f'Incorrect code. {remaining} attempt{"s" if remaining != 1 else ""} remaining.'


class DemoRequest(models.Model):
    email = models.EmailField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.email
