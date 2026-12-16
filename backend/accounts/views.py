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
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import User


def _read_json(request: HttpRequest) -> dict[str, object] | None:
    try:
        data = json.loads(request.body)
    except (JSONDecodeError, UnicodeDecodeError):
        return None
    return data if isinstance(data, dict) else None


def _user_json(user: User) -> dict[str, object]:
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
