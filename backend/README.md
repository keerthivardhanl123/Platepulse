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

## PostgreSQL configuration

The default database remains SQLite. PostgreSQL is selected only by setting `DJANGO_DB_ENGINE=postgresql`.
Create a backend-only `.env` from `backend/.env.example` or set the variables in the process environment.
Never commit `.env` or database passwords.

Example PostgreSQL variables:

```dotenv
DJANGO_DB_ENGINE=postgresql
DJANGO_DB_NAME=platepulse
DJANGO_DB_USER=platepulse_app
DJANGO_DB_PASSWORD=replace-with-a-secret
DJANGO_DB_HOST=127.0.0.1
DJANGO_DB_PORT=5432
DJANGO_DB_SSLMODE=prefer
DJANGO_DB_CONN_MAX_AGE=60
DJANGO_DB_CONN_HEALTH_CHECKS=true
```

PostgreSQL installation and the local/hosted database service are not required to develop with the SQLite fallback.
On Windows, PostgreSQL 17 can be installed with:

```powershell
winget install --exact --id PostgreSQL.PostgreSQL.17
```

For PostgreSQL, use the official `psycopg[binary]` driver and create a dedicated application login:

```sql
CREATE USER platepulse_app WITH PASSWORD 'replace-with-a-secret';
CREATE DATABASE platepulse OWNER platepulse_app;
GRANT ALL PRIVILEGES ON DATABASE platepulse TO platepulse_app;
```

The application user is not a superuser and must not own or manage PostgreSQL roles.
Use `DJANGO_DB_SSLMODE=require` for hosted or internet-accessible PostgreSQL; use `prefer` only for local development.

Django tests require a separate, non-superuser role with `CREATEDB` permission. Add test-only credentials to the backend `.env`:

```dotenv
DJANGO_DB_TEST_NAME=test_platepulse
DJANGO_DB_TEST_USER=platepulse_test
DJANGO_DB_TEST_PASSWORD=replace-with-a-test-only-secret
```

Create the test role without application privileges:

```sql
CREATE ROLE platepulse_test LOGIN CREATEDB NOSUPERUSER NOCREATEROLE;
ALTER ROLE platepulse_test PASSWORD 'replace-with-a-test-only-secret';
```

Verify the selected database and migrations:

```powershell
.\.venv\Scripts\python.exe backend\manage.py dbshell
.\.venv\Scripts\python.exe backend\manage.py check
.\.venv\Scripts\python.exe backend\manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe backend\manage.py migrate --plan
```

### SQLite to PostgreSQL migration

Before a migration, verify the source database and create a consistent backup:

```powershell
Copy-Item backend\db.sqlite3 "backend\backups\db.sqlite3.$((Get-Date -Format yyyyMMdd-HHmmss)).bak"
```

The repository includes a backup/export helper:

```powershell
powershell -ExecutionPolicy Bypass -File backend\scripts\migrate_sqlite_to_postgresql.ps1 `
  -Python (Resolve-Path .\.venv\Scripts\python.exe)
```

It creates a timestamped SQLite backup and exports `accounts` and `operations` data. It does not modify PostgreSQL during this export-only run.
After reviewing PostgreSQL connectivity and migrations, run the load step explicitly:

```powershell
powershell -ExecutionPolicy Bypass -File backend\scripts\migrate_sqlite_to_postgresql.ps1 `
  -Python (Resolve-Path .\.venv\Scripts\python.exe) `
  -LoadIntoPostgresql
```

The load step performs `migrate --noinput` and `loaddata` only. Do not run it against a database that already contains duplicate application records.

For a manual migration:

```powershell
.\.venv\Scripts\python.exe backend\manage.py dumpdata accounts operations --natural-foreign --natural-primary --indent 2 --output backend\backups\platepulse-data.json
# Set DJANGO_DB_ENGINE=postgresql and all DJANGO_DB_* variables before the next commands.
.\.venv\Scripts\python.exe backend\manage.py migrate --noinput
.\.venv\Scripts\python.exe backend\manage.py loaddata backend\backups\platepulse-data.json
```

Verify the migration by running counts and application tests while PostgreSQL is selected.
Keep the SQLite backup and JSON export until row counts and application behavior have been verified.

### Backup and recovery

For SQLite:

```powershell
$stamp=Get-Date -Format "yyyyMMdd-HHmmss"
Copy-Item backend\db.sqlite3 "backend\backups\db.sqlite3.$stamp.bak"
Get-FileHash "backend\backups\db.sqlite3.$stamp.bak" -Algorithm SHA256
```

For PostgreSQL:

```powershell
pg_dump --format=custom --file="backend\backups\platepulse.$((Get-Date -Format yyyyMMdd-HHmmss)).dump" platepulse
pg_restore --clean --if-exists --dbname=platepulse backend\backups\platepulse.dump
```

Keep PostgreSQL backups in a protected location outside the repository for recovery in case the local workspace or Git data is lost.

## NGO partner and surplus recovery APIs

The recovery milestone uses dedicated role and profile models:

- `ngo_partner` users require a campus administrator approval before login activation.
- NGO profiles contain organization, contact, service-area, verification, and campus-assignment data.
- Campus administrators approve or reject profiles at `/api/v1/ngos/`.
- NGO registration is available at `POST /api/auth/ngo/register/`.
- Surplus offers are available at `/api/v1/surplus-offers/`.

Recovery actions use explicit endpoints:

- `POST /api/v1/surplus-offers/<id>/submit/`
- `POST /api/v1/surplus-offers/<id>/review/`
- `POST /api/v1/surplus-offers/<id>/claim/`
- `POST /api/v1/surplus-offers/<id>/decline/`
- `POST /api/v1/surplus-offers/<id>/schedule/`
- `POST /api/v1/surplus-offers/<id>/collect/`
- `POST /api/v1/surplus-offers/<id>/handover/`
- `POST /api/v1/surplus-offers/<id>/cancel/`

Offers move through `DRAFT`, `PENDING_APPROVAL`, `AVAILABLE`, `CLAIMED`, `COLLECTION_SCHEDULED`, `COLLECTED`, `HANDED_OVER`, `REJECTED`, `EXPIRED`, and `CANCELLED`.
Every state change is recorded in `SurplusFoodStatusHistory`.

Safety approvals are human-operated reviews with structured checkboxes and reviewer information.
PlatePulse does not invent or certify regulatory temperature or holding limits and does not use AI to approve food.
The approved safety decision requires all four human checklist confirmations at both serializer and database levels.

Apply the recovery migration:

```powershell
.\.venv\Scripts\python.exe backend\manage.py migrate --noinput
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
