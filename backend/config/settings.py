import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Local development reads backend/.env. To run a command against production (for example
# createsuperuser on Supabase), set DJANGO_ENV_FILE=.env.prod. Both files follow .env.example
# line for line. Variables already set in the environment (Render) always win.
ENV_FILE = BASE_DIR / os.getenv("DJANGO_ENV_FILE", ".env")
load_dotenv(ENV_FILE)


def _list(name, default=""):
    return [part.strip().rstrip("/") for part in os.getenv(name, default).split(",") if part.strip()]


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "local-only-insecure-key")
DEBUG = os.getenv("DJANGO_DEBUG", "true").lower() in {"1", "true", "yes"}
ALLOWED_HOSTS = _list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
if os.getenv("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])
CSRF_TRUSTED_ORIGINS = _list("CSRF_TRUSTED_ORIGINS")
if os.getenv("RENDER_EXTERNAL_HOSTNAME"):
    CSRF_TRUSTED_ORIGINS.append(f"https://{os.environ['RENDER_EXTERNAL_HOSTNAME']}")
# Website origins allowed to call the API. "*" allows any origin (handy for preview deploys).
CORS_ALLOWED_ORIGINS = _list("CORS_ALLOWED_ORIGINS", "http://localhost:3210,http://127.0.0.1:3210")

INSTALLED_APPS = [
    "admin_ui",  # the admin skin (from lumi-lane-version2); must come before django.contrib.admin
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "config.apps.CoreConfig",
    "accounts",
    "menu",
    "bookings",
    "orders",
    "passport",
    "content",
]

MIDDLEWARE = [
    "config.middleware.CorsMiddleware",
    "config.middleware.ApiErrorMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [],
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WSGI_APPLICATION = "config.wsgi.application"

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
if DATABASE_URL:
    from urllib.parse import unquote, urlparse

    parsed = urlparse(DATABASE_URL)
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise RuntimeError("DATABASE_URL must use postgres:// or postgresql://")
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(parsed.path.lstrip("/")),
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname,
        "PORT": parsed.port or 5432,
        "OPTIONS": {"sslmode": os.getenv("DB_SSLMODE", "require")},
        "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
    }}
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}
# Postgres schema for every Le Bon table (config/apps.py). "lebon" keeps them apart from anything
# else in the same Supabase database; empty = the default "public" schema.
DB_SCHEMA = os.getenv("DB_SCHEMA", "").strip()
if DB_SCHEMA and not DB_SCHEMA.replace("_", "").isalnum():
    raise RuntimeError("DB_SCHEMA may only contain letters, digits and underscores")

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
]

# Le Bon is in Dernancourt, SA: every date and time is Adelaide time (ACST/ACDT).
LANGUAGE_CODE = "en-au"
TIME_ZONE = "Australia/Adelaide"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    # hashed, compressed files in production (after collectstatic); plain files locally and in tests
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
        if DEBUG
        else "whitenoise.storage.CompressedManifestStaticFilesStorage"
    },
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Email: new bookings, quote requests and orders are emailed to the café through Brevo's API.
# Without BREVO_API_KEY (local) the emails are printed in the terminal instead.
BREVO_API_KEY = os.getenv("BREVO_API_KEY", "").strip()
BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"
EMAIL_BACKEND = "config.email.BrevoEmailBackend" if BREVO_API_KEY else "django.core.mail.backends.console.EmailBackend"
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "Le Bon <no-reply@example.com>")
# Comma-separated inboxes that receive the alerts; empty = no alerts.
NOTIFICATION_EMAILS = _list("BOOKING_NOTIFICATION_EMAIL")
# Public URL of this API, for the admin links in those emails.
PUBLIC_BACKEND_URL = os.getenv("PUBLIC_BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")

# The website itself (Cloudflare Pages). Its address is for the previews in the admin and to see which
# content is online; the deploy hook is what Publish calls to build it again (a secret: anyone who
# has it can start builds). Cloudflare: the Pages project, Settings, Builds, Deploy hooks.
WEBSITE_URL = (os.getenv("WEBSITE_URL") or ("http://localhost:3210" if DEBUG else "https://lebon-kumo.pages.dev")).rstrip("/")
WEBSITE_DEPLOY_HOOK_URL = os.getenv("WEBSITE_DEPLOY_HOOK_URL", "").strip()

# Le Bon Passport: one purchase = one stamp, this many stamps = one free coffee.
PASSPORT_STAMPS_FOR_REWARD = int(os.getenv("PASSPORT_STAMPS_FOR_REWARD", "8"))

CSRF_FAILURE_VIEW = "config.errors.csrf_failure"

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
