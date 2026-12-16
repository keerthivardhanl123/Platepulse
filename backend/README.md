# PlatePulse Django API

This Django service provides email/password registration, session login/logout, current-account lookup, CSRF tokens, password reset, and campus-scoped meal and kitchen operations APIs. Sessions use Django's database-backed session engine; the frontend never stores passwords or session identifiers in local storage.

## Local development

From the repository root, activate the existing Python environment, then run:

```powershell
.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000
```

In another terminal:

```powershell
Set-Location frontend
npm.cmd run dev
```

The versioned API uses Django REST Framework with the existing session authentication and CSRF protection. Create campuses and assign a campus and role to each account in Django admin (`/admin/`); self-registration remains a standard student account and cannot assign itself a campus or privileged role. Operational APIs do not create sample records.

### Operational API

- `GET|POST /api/v1/meals/` — students can view their campus meal sessions; kitchen staff and campus admins can create sessions.
- `GET|POST /api/v1/meal-intentions/` — students manage only their own intentions; kitchen staff and campus admins receive meal-session aggregates only.
- `PATCH /api/v1/meal-intentions/<id>/` — a student can update their own intention before that session's check-in cutoff.
- `GET|POST /api/v1/kitchen/menu-items/` — campus-scoped dish catalog.
- `GET|POST /api/v1/kitchen/production/` — one prepared-quantity record per dish and meal session.
- `GET|POST /api/v1/kitchen/consumption/` — one served-quantity record per dish and meal session; production must exist first.
- `GET|POST /api/v1/kitchen/waste/` — one waste record per dish and meal session; production and consumption must exist first. Unserved surplus must equal prepared minus served; plate waste cannot exceed served quantity.

Quantities are decimal kilograms, stored to three decimal places. Kitchen records are append-only through the API and linked to the campus, meal session, dish, and staff account that recorded them. The database prevents negative quantities and duplicate per-session/per-dish records.

Run all backend tests with:

```powershell
.\.venv\Scripts\python.exe backend\manage.py test accounts operations
```

Vite forwards `/api` requests to `http://127.0.0.1:8000`. In development, password-reset messages are printed to the Django server console. Configure `DJANGO_EMAIL_BACKEND`, `DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_HOST_USER`, `DJANGO_EMAIL_HOST_PASSWORD`, and `DJANGO_DEFAULT_FROM_EMAIL` to deliver email through an SMTP provider.

## Deployment

Set `DJANGO_DEBUG=false`, a strong `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, and `FRONTEND_BASE_URL`. Set `DJANGO_SECURE_HSTS_SECONDS` (for example, `31536000`) only after the domain is confirmed to serve HTTPS consistently. Leave HSTS subdomain/preload options disabled unless every affected domain is permanently HTTPS-only. Set the email environment variables to a real mail provider and serve the frontend and API on the same origin (or configure a trusted reverse proxy that sets `X-Forwarded-Proto`). The default SQLite database and console email backend are for local development; use a production database and email provider for deployment. Keep secure session/CSRF cookies enabled.

Self-registration creates a standard account only; it does not grant campus-admin or privileged roles.
