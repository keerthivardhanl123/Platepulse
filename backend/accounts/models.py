from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q


class Campus(models.Model):
    name = models.CharField(max_length=200, unique=True)
    code = models.CharField(max_length=32, unique=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class EmailUserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=self.normalize_email(email).lower(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("A superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("A superuser must have is_superuser=True.")
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        KITCHEN_STAFF = "kitchen_staff", "Kitchen staff"
        CAMPUS_ADMIN = "campus_admin", "Campus admin"
        NGO_PARTNER = "ngo_partner", "NGO partner"

    username = None
    email = models.EmailField(unique=True)
    campus = models.ForeignKey(
        Campus,
        blank=True,
        null=True,
        on_delete=models.PROTECT,
        related_name="members",
    )
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = EmailUserManager()

    class Meta:
        indexes = [
            models.Index(fields=["campus", "role"], name="user_campus_role_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(role__in=["student", "kitchen_staff", "campus_admin", "ngo_partner"]),
                name="user_role_valid",
            ),
        ]


class NGOProfile(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        REJECTED = "rejected", "Rejected"
        SUSPENDED = "suspended", "Suspended"

    user = models.OneToOneField(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="ngo_profile",
    )
    organization_name = models.CharField(max_length=200)
    registration_number = models.CharField(max_length=100, blank=True)
    contact_name = models.CharField(max_length=150)
    contact_email = models.EmailField()
    contact_phone = models.CharField(max_length=40)
    service_cities = models.TextField()
    service_locations = models.TextField()
    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
    )
    campuses = models.ManyToManyField(
        Campus,
        blank=True,
        related_name="ngo_partners",
    )
    verified_by = models.ForeignKey(
        "accounts.User",
        blank=True,
        null=True,
        on_delete=models.PROTECT,
        related_name="verified_ngo_profiles",
    )
    verified_at = models.DateTimeField(blank=True, null=True)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["organization_name"]
        indexes = [
            models.Index(fields=["verification_status"], name="ngo_verification_idx"),
        ]

    def clean(self):
        self.organization_name = self.organization_name.strip()
        self.contact_name = self.contact_name.strip()
        self.contact_email = self.contact_email.strip().lower()
        self.contact_phone = self.contact_phone.strip()
        if not self.organization_name:
            raise ValidationError({"organization_name": "Organization name is required."})
        if not self.contact_name:
            raise models.ValidationError({"contact_name": "Contact name is required."})
