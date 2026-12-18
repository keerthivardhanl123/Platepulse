import json
from json import JSONDecodeError

from django import forms
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.forms import PasswordResetForm
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import Campus, NGOProfile, User


def _read_json(request: HttpRequest) -> dict[str, object] | None:
    try:
        data = json.loads(request.body)
    except (JSONDecodeError, UnicodeDecodeError):
        return None
    return data if isinstance(data, dict) else None


def _user_json(user: User) -> dict[str, object]:
    ngo_profile = None
    if hasattr(user, "ngo_profile"):
        ngo_profile = {
            "id": user.ngo_profile.pk,
            "organization_name": user.ngo_profile.organization_name,
            "verification_status": user.ngo_profile.verification_status,
        }
    return {
        "id": user.pk,
        "name": user.get_full_name() or user.email,
        "email": user.email,
        "role": user.role,
        "campus": (
            {
                "id": user.campus.pk,
                "name": user.campus.name,
                "code": user.campus.code,
            }
            if user.campus_id
            else None
        ),
        "ngo_profile": ngo_profile,
    }


def _validation_errors(error: ValidationError) -> list[str]:
    return list(error.messages)


@require_GET
@ensure_csrf_cookie
@never_cache
def csrf_token(request: HttpRequest) -> JsonResponse:
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
@never_cache
def register(request: HttpRequest) -> JsonResponse:
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    errors: dict[str, list[str]] = {}

    if not name:
        errors["name"] = ["Enter your name."]
    elif len(name) > 150:
        errors["name"] = ["Name must be 150 characters or fewer."]

    try:
        email = forms.EmailField().clean(email)
    except ValidationError as error:
        errors["email"] = _validation_errors(error)
    if "email" not in errors and User.objects.filter(email__iexact=email).exists():
        errors["email"] = ["An account with this email already exists."]

    try:
        validate_password(password, User(email=email, first_name=name))
    except ValidationError as error:
        errors["password"] = _validation_errors(error)

    if errors:
        return JsonResponse({"error": "Please review the highlighted fields.", "errors": errors}, status=400)

    try:
        with transaction.atomic():
            user = User.objects.create_user(email=email, password=password, first_name=name)
    except IntegrityError:
        return JsonResponse(
            {"error": "Please review the highlighted fields.", "errors": {"email": ["An account with this email already exists."]}},
            status=400,
        )
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    request.session.set_expiry(0)
    return JsonResponse({"user": _user_json(user)}, status=201)


@require_POST
@never_cache
def login_view(request: HttpRequest) -> JsonResponse:
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    user = authenticate(request, username=email, password=password)
    if user is None:
        return JsonResponse({"error": "Email or password is incorrect."}, status=400)

    login(request, user)
    request.session.set_expiry(60 * 60 * 24 * 14 if data.get("rememberMe") is True else 0)
    return JsonResponse({"user": _user_json(user)})


@require_POST
@never_cache
def logout_view(request: HttpRequest) -> JsonResponse:
    logout(request)
    return JsonResponse({"message": "Signed out."})


@require_POST
@never_cache
def ngo_register(request: HttpRequest) -> JsonResponse:
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    organization_name = str(data.get("organizationName", "")).strip()
    registration_number = str(data.get("registrationNumber", "")).strip()
    contact_name = str(data.get("contactName", "")).strip()
    contact_email = str(data.get("contactEmail", email)).strip().lower()
    contact_phone = str(data.get("contactPhone", "")).strip()
    service_cities = str(data.get("serviceCities", "")).strip()
    service_locations = str(data.get("serviceLocations", "")).strip()

    errors: dict[str, list[str]] = {}
    if not name:
        errors["name"] = ["Enter the account holder name."]
    if not organization_name:
        errors["organizationName"] = ["Enter the organization name."]
    if not contact_name:
        errors["contactName"] = ["Enter a contact name."]
    if not contact_phone:
        errors["contactPhone"] = ["Enter a contact phone number."]
    if not service_cities:
        errors["serviceCities"] = ["Enter at least one service city."]
    if not service_locations:
        errors["serviceLocations"] = ["Enter service locations or collection areas."]

    try:
        email = forms.EmailField().clean(email)
    except ValidationError as error:
        errors["email"] = _validation_errors(error)
    if "email" not in errors and User.objects.filter(email__iexact=email).exists():
        errors["email"] = ["An account with this email already exists."]
    try:
        contact_email = forms.EmailField().clean(contact_email)
    except ValidationError as error:
        errors["contactEmail"] = _validation_errors(error)

    try:
        validate_password(password, User(email=email, first_name=name))
    except ValidationError as error:
        errors["password"] = _validation_errors(error)

    if errors:
        return JsonResponse({"error": "Please review the highlighted fields.", "errors": errors}, status=400)

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=name,
                role=User.Role.NGO_PARTNER,
                is_active=False,
            )
            from .models import NGOProfile
            NGOProfile.objects.create(
                user=user,
                organization_name=organization_name,
                registration_number=registration_number,
                contact_name=contact_name,
                contact_email=contact_email,
                contact_phone=contact_phone,
                service_cities=service_cities,
                service_locations=service_locations,
            )
    except IntegrityError:
        return JsonResponse(
            {
                "error": "Please review the highlighted fields.",
                "errors": {"email": ["An account with this email already exists."]},
            },
            status=400,
        )

    return JsonResponse(
        {
            "message": "NGO registration submitted. An administrator must verify and activate the account.",
            "organizationName": organization_name,
        },
        status=202,
    )


def _ngo_profile_json(profile: NGOProfile) -> dict[str, object]:
    return {
        "id": profile.pk,
        "organizationName": profile.organization_name,
        "registrationNumber": profile.registration_number,
        "contactName": profile.contact_name,
        "contactEmail": profile.contact_email,
        "contactPhone": profile.contact_phone,
        "serviceCities": profile.service_cities,
        "serviceLocations": profile.service_locations,
        "verificationStatus": profile.verification_status,
        "campusIds": list(profile.campuses.values_list("pk", flat=True)),
        "verifiedAt": profile.verified_at.isoformat() if profile.verified_at else None,
        "rejectionReason": profile.rejection_reason,
        "accountActive": profile.user.is_active,
    }


@require_GET
@never_cache
def ngo_profile_list(request: HttpRequest) -> JsonResponse:
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    if request.user.role != User.Role.CAMPUS_ADMIN:
        return JsonResponse({"error": "A campus administrator account is required."}, status=403)
    profiles = NGOProfile.objects.filter(
        campuses=request.user.campus
    ).distinct() | NGOProfile.objects.filter(verification_status=NGOProfile.VerificationStatus.PENDING)
    profiles = profiles.distinct().select_related("user").prefetch_related("campuses").order_by("-created_at")
    return JsonResponse({"profiles": [_ngo_profile_json(profile) for profile in profiles]})


@require_POST
@never_cache
def ngo_profile_approve(request: HttpRequest, pk: int) -> JsonResponse:
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    if request.user.role != User.Role.CAMPUS_ADMIN:
        return JsonResponse({"error": "A campus administrator account is required."}, status=403)
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)
    try:
        profile = NGOProfile.objects.select_related("user").get(pk=pk)
    except NGOProfile.DoesNotExist:
        return JsonResponse({"error": "NGO profile was not found."}, status=404)
    campus_ids = data.get("campusIds", [])
    if not isinstance(campus_ids, list) or not campus_ids:
        return JsonResponse(
            {"error": "Please review the highlighted fields.", "errors": {"campusIds": ["Select at least one campus."]}},
            status=400,
        )
    try:
        campuses = list(Campus.objects.filter(pk__in=[int(value) for value in campus_ids], is_active=True))
    except (TypeError, ValueError):
        return JsonResponse({"error": "Campus IDs must be valid integers."}, status=400)
    if request.user.campus_id not in [campus.pk for campus in campuses]:
        return JsonResponse({"error": "An administrator may only assign their own campus.", "campusIds": []}, status=403)
    if profile.verification_status not in (
        NGOProfile.VerificationStatus.PENDING,
        NGOProfile.VerificationStatus.SUSPENDED,
    ):
        return JsonResponse({"error": "This profile cannot be approved from its current state."}, status=409)
    with transaction.atomic():
        profile = NGOProfile.objects.select_for_update().select_related("user").get(pk=pk)
        profile.verification_status = NGOProfile.VerificationStatus.VERIFIED
        profile.verified_by = request.user
        profile.verified_at = timezone.now()
        profile.rejection_reason = ""
        profile.save(update_fields=[
            "verification_status",
            "verified_by",
            "verified_at",
            "rejection_reason",
            "updated_at",
        ])
        profile.campuses.set(campus_ids)
        profile.user.is_active = True
        profile.user.save(update_fields=["is_active"])
    return JsonResponse({"profile": _ngo_profile_json(profile)})


@require_POST
@never_cache
def ngo_profile_reject(request: HttpRequest, pk: int) -> JsonResponse:
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)
    if request.user.role != User.Role.CAMPUS_ADMIN:
        return JsonResponse({"error": "A campus administrator account is required."}, status=403)
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)
    reason = str(data.get("reason", "")).strip()
    if not reason:
        return JsonResponse(
            {"error": "Please review the highlighted fields.", "errors": {"reason": ["Enter a rejection reason."]}},
            status=400,
        )
    try:
        profile = NGOProfile.objects.select_related("user").prefetch_related("campuses").get(pk=pk)
    except NGOProfile.DoesNotExist:
        return JsonResponse({"error": "NGO profile was not found."}, status=404)
    if (
        profile.verification_status == NGOProfile.VerificationStatus.VERIFIED
        and not profile.campuses.filter(pk=request.user.campus_id).exists()
    ):
        return JsonResponse({"error": "You cannot reject an NGO assigned to another campus."}, status=403)
    with transaction.atomic():
        profile.verification_status = NGOProfile.VerificationStatus.REJECTED
        profile.rejection_reason = reason
        profile.verified_by = request.user
        profile.verified_at = timezone.now()
        profile.save(update_fields=[
            "verification_status",
            "rejection_reason",
            "verified_by",
            "verified_at",
            "updated_at",
        ])
        profile.user.is_active = False
        profile.user.save(update_fields=["is_active"])
    return JsonResponse({"profile": _ngo_profile_json(profile)})


@require_GET
@never_cache
def current_user(request: HttpRequest) -> JsonResponse:
    if not request.user.is_authenticated:
        return JsonResponse({"user": None})
    return JsonResponse({"user": _user_json(request.user)})


@require_POST
@never_cache
def password_change(request: HttpRequest) -> JsonResponse:
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)

    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    current_password = str(data.get("currentPassword", ""))
    if not request.user.check_password(current_password):
        return JsonResponse(
            {"error": "The current password is incorrect.", "errors": {"currentPassword": ["Check your current password."]}},
            status=400,
        )

    new_password = str(data.get("newPassword", ""))
    try:
        validate_password(new_password, request.user)
    except ValidationError as error:
        return JsonResponse(
            {"error": "Please choose a stronger password.", "errors": {"newPassword": _validation_errors(error)}},
            status=400,
        )

    request.user.set_password(new_password)
    request.user.save(update_fields=["password"])
    update_session_auth_hash(request, request.user)
    return JsonResponse({"message": "Your password has been updated."})


@require_POST
@never_cache
def password_reset_request(request: HttpRequest) -> JsonResponse:
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    form = PasswordResetForm({"email": str(data.get("email", "")).strip().lower()})
    if not form.is_valid():
        return JsonResponse(
            {"error": "Enter a valid email address.", "errors": {"email": _validation_errors(form.errors.as_data()["email"][0])}},
            status=400,
        )

    form.save(
        request=request,
        use_https=request.is_secure(),
        email_template_name="registration/password_reset_email.html",
        subject_template_name="registration/password_reset_subject.txt",
        extra_email_context={"frontend_url": settings.FRONTEND_BASE_URL},
    )
    return JsonResponse(
        {"message": "If an account exists for that email, password reset instructions have been sent."},
        status=202,
    )


@require_POST
@never_cache
def password_reset_confirm(request: HttpRequest) -> JsonResponse:
    data = _read_json(request)
    if data is None:
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    user_model = get_user_model()
    try:
        user_id = force_str(urlsafe_base64_decode(str(data.get("uid", ""))))
        user = user_model._default_manager.get(pk=user_id)
    except (TypeError, ValueError, OverflowError, user_model.DoesNotExist):
        return JsonResponse({"error": "This password reset link is invalid or has expired."}, status=400)

    token = str(data.get("token", ""))
    if not default_token_generator.check_token(user, token):
        return JsonResponse({"error": "This password reset link is invalid or has expired."}, status=400)

    password = str(data.get("password", ""))
    try:
        validate_password(password, user)
    except ValidationError as error:
        return JsonResponse(
            {"error": "Please choose a stronger password.", "errors": {"password": _validation_errors(error)}},
            status=400,
        )

    user.set_password(password)
    user.save(update_fields=["password"])
    return JsonResponse({"message": "Password updated. You can now sign in."})
