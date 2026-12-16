import json

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.test import Client, TestCase, override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode


User = get_user_model()


class AuthApiTests(TestCase):
    def setUp(self) -> None:
        self.client = Client(enforce_csrf_checks=True)
        csrf_response = self.client.get("/api/auth/csrf/")
        self.csrf_token = csrf_response.json()["csrfToken"]

    def post_json(self, path: str, data: dict[str, object], *, csrf: bool = True):
        headers = {"HTTP_X_CSRFTOKEN": self.csrf_token} if csrf else {}
        return self.client.post(path, data=json.dumps(data), content_type="application/json", **headers)

    def create_user(self, email: str = "dining.team@example.com", password: str = "A-valid-demo-passphrase-42"):
        user = User(email=email, first_name="Dining Team")
        user.set_password(password)
        user.save()
        return user

    def test_registration_creates_a_hashed_password_and_session(self) -> None:
        response = self.post_json(
            "/api/auth/register/",
            {"name": "Dining Team", "email": "Team@example.com", "password": "A-valid-demo-passphrase-42"},
        )

        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email="team@example.com")
        self.assertTrue(user.check_password("A-valid-demo-passphrase-42"))
        self.assertEqual(response.json()["user"]["name"], "Dining Team")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        profile = self.client.get("/api/auth/me/").json()["user"]
        self.assertEqual(profile["role"], "student")
        self.assertIsNone(profile["campus"])

    def test_registration_requires_csrf(self) -> None:
        response = self.post_json(
            "/api/auth/register/",
            {"name": "Dining Team", "email": "team@example.com", "password": "A-valid-demo-passphrase-42"},
            csrf=False,
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(User.objects.filter(email="team@example.com").exists())

    def test_registration_rejects_duplicate_email_case_insensitively(self) -> None:
        self.create_user(email="team@example.com")

        response = self.post_json(
            "/api/auth/register/",
            {"name": "Another Team", "email": "TEAM@example.com", "password": "Another-valid-passphrase-42"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.json()["errors"])
        self.assertEqual(User.objects.filter(email__iexact="team@example.com").count(), 1)

    def test_login_and_logout_manage_the_session(self) -> None:
        self.create_user(email="dining.team@example.com")

        response = self.post_json(
            "/api/auth/login/",
            {"email": "DINING.TEAM@example.com", "password": "A-valid-demo-passphrase-42", "rememberMe": True},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.session.get_expiry_age(), 60 * 60 * 24 * 14)

        self.csrf_token = self.client.get("/api/auth/csrf/").json()["csrfToken"]
        logout_response = self.post_json("/api/auth/logout/", {})
        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(logout_response.json(), {"message": "Signed out."})
        self.assertEqual(self.client.get("/api/auth/me/").json(), {"user": None})

    def test_invalid_login_does_not_disclose_account_existence(self) -> None:
        self.create_user()

        known_email = self.post_json(
            "/api/auth/login/",
            {"email": "dining.team@example.com", "password": "wrong"},
        )
        unknown_email = self.post_json(
            "/api/auth/login/",
            {"email": "nobody@example.com", "password": "wrong"},
        )

        self.assertEqual(known_email.status_code, 400)
        self.assertEqual(known_email.json(), unknown_email.json())

    def test_password_change_validates_current_password_and_keeps_session(self) -> None:
        user = self.create_user(email="team@example.com")
        self.client.force_login(user)

        invalid_response = self.post_json(
            "/api/auth/password-change/",
            {"currentPassword": "wrong", "newPassword": "Another-valid-passphrase-42"},
        )
        self.assertEqual(invalid_response.status_code, 400)

        response = self.post_json(
            "/api/auth/password-change/",
            {"currentPassword": "A-valid-demo-passphrase-42", "newPassword": "Another-valid-passphrase-42"},
        )

        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password("Another-valid-passphrase-42"))
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_password_reset_response_does_not_disclose_account_existence(self) -> None:
        self.create_user(email="team@example.com")

        known_email = self.post_json("/api/auth/password-reset/", {"email": "team@example.com"})
        self.assertEqual(known_email.status_code, 202)
        self.assertEqual(len(mail.outbox), 1)

        unknown_email = self.post_json("/api/auth/password-reset/", {"email": "nobody@example.com"})
        self.assertEqual(unknown_email.status_code, 202)
        self.assertEqual(known_email.json(), unknown_email.json())
        self.assertEqual(len(mail.outbox), 1)

    def test_password_reset_confirm_rejects_bad_tokens_and_updates_password(self) -> None:
        user = self.create_user(email="team@example.com")
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        invalid_response = self.post_json(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": "invalid-token", "password": "Another-valid-passphrase-42"},
        )
        self.assertEqual(invalid_response.status_code, 400)

        response = self.post_json(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "password": "Another-valid-passphrase-42"},
        )

        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password("Another-valid-passphrase-42"))
