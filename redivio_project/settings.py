"""
Django settings for redivio_project project.
"""

import os
import sys
from pathlib import Path
import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

# Lightweight .env loader (no external dependency required)
_env_file = BASE_DIR / ".env"
if _env_file.is_file():
    try:
        with open(_env_file, "r", encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if not _line or _line.startswith("#") or "=" not in _line:
                    continue
                _k, _v = _line.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
    except Exception:
        pass

# =========================================================
# SECURITY
# =========================================================

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "django-insecure-change-this-in-production")
DEBUG = os.environ.get("DJANGO_DEBUG", "False").lower() in ("true", "1", "yes")
ALLOWED_HOSTS = ["ahmedali717.pythonanywhere.com", "localhost", "127.0.0.1", ".trycloudflare.com"]

# ضروري جداً لعمل الـ Vue.js مع السيرفر الجديد
CSRF_TRUSTED_ORIGINS = [
    "https://ahmedali717.pythonanywhere.com",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "https://*.trycloudflare.com",
]

# إجبار جانغو على وضع / في نهاية الروابط
APPEND_SLASH = True

# =========================================================
# INSTALLED APPS
# =========================================================

INSTALLED_APPS = [
    "jazzmin",

    # Core
    "apps.core",

    # Django
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # Third Party
    "rest_framework",
    "corsheaders",

    # Business Apps
    "apps.item_master",
    "apps.wms",
    "apps.procurement",
    "apps.sales",
    "apps.accounting",
    "apps.contracting",
    "apps.restaurant_pos",
    "apps.ecommerce",
    "apps.ai_assistant",
]

# =========================================================
# MIDDLEWARE
# =========================================================

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    'whitenoise.middleware.WhiteNoiseMiddleware',
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",  # ✅ مضاف لتحويل اللغة
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",

    # ✅ Tenant Resolver (your middleware)
    "apps.core.middleware.TenantMiddleware",
]

ROOT_URLCONF = "redivio_project.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.template.context_processors.i18n",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "redivio_project.wsgi.application"

# =========================================================
# DATABASE
# =========================================================

DATABASE_URL = os.environ.get("DATABASE_URL", "")

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# =========================================================
# PASSWORD VALIDATION
# =========================================================

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# =========================================================
# INTERNATIONALIZATION
# =========================================================

LANGUAGE_CODE = "en"  # اللغة الافتراضية
TIME_ZONE = "UTC"
USE_I18N = True
USE_L10N = True  # تفعيل التنسيقات المحلية (التاريخ والأرقام)
USE_TZ = True

from django.utils.translation import gettext_lazy as _

LANGUAGES = [
    ('en', _('English')),
    ('ar', _('Arabic')),
]

LOCALE_PATHS = [
    os.path.join(BASE_DIR, 'locale'),
]

# =========================================================
# STATIC & MEDIA
# =========================================================

STATIC_URL = "static/"
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')

# نستخدم التخزين العادي مع تفعيل Finders في Whitenoise لخدمة الملفات الثابتة بأمان مع DEBUG=False
STATICFILES_STORAGE = 'django.contrib.staticfiles.storage.StaticFilesStorage'
WHITENOISE_MANIFEST_STRICT = False
WHITENOISE_USE_FINDERS = True
WHITENOISE_AUTOREFRESH = True

STATICFILES_DIRS = [
    BASE_DIR / "redivio_project/static",
]

MEDIA_URL = "/media/"
MEDIA_ROOT = os.path.join(BASE_DIR, "media")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# =========================================================
# CORS
# =========================================================

CORS_ALLOW_ALL_ORIGINS = True

# =========================================================
# REST FRAMEWORK
# =========================================================

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework.authentication.SessionAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
}

# =========================================================
# GOOGLE LOGIN (Optional)
# =========================================================

GOOGLE_CLIENT_ID = "your-google-client-id"

# =========================================================
# JAZZMIN (Admin UI Branding)
# =========================================================

JAZZMIN_SETTINGS = {
    "site_title": "Redivio ERP",
    "site_header": "Redivio",
    "site_brand": "REDIVIO",
    "site_logo": "brand/logo_r.png",
    "login_logo": "brand/logo_r.png",
    "search_model": ["item_master.Material", "sales.SalesOrder", "procurement.PurchaseOrder", "restaurant_pos.Recipe", "restaurant_pos.POSOrder"],
    "order_with_respect_to": ["core", "item_master", "wms", "procurement", "sales", "restaurant_pos"],
    "icons": {
        "auth": "fas fa-users-cog",
        "auth.user": "fas fa-user",
        "auth.Group": "fas fa-users",
        "core.OpCo": "fas fa-building",
        "item_master.Material": "fas fa-box-open",
        "wms.Plant": "fas fa-warehouse",
        "wms.StockQuant": "fas fa-cubes",
        "procurement.PurchaseOrder": "fas fa-shopping-cart",
        "procurement.Vendor": "fas fa-truck",
        "sales.SalesOrder": "fas fa-file-invoice-dollar",
        "sales.Customer": "fas fa-users",
        "restaurant_pos.Recipe": "fas fa-utensils",
        "restaurant_pos.POSOrder": "fas fa-cash-register",
    },
    "show_ui_builder": False,
}

JAZZMIN_UI_TWEAKS = {
    "navbar": "navbar-dark navbar-black",
    "sidebar": "sidebar-dark-black",
    "theme": "flatly",
    "button_classes": {
        "primary": "btn-dark",
        "secondary": "btn-outline-secondary",
        "info": "btn-info",
        "warning": "btn-warning",
        "danger": "btn-danger",
        "success": "btn-success",
    },
}

# =========================================================
# SECURITY HEADERS (Fix for Vue.js Block issues)
# =========================================================

# السماح للـ Vue.js بتنفيذ العمليات الحسابية (eval) داخل المتصفح
# ده هيحل مشكلة "Content Security Policy blocks the use of eval"
CSP_DEFAULT_SRC = ("'self'", "https://unpkg.com", "https://cdnjs.cloudflare.com")
CSP_SCRIPT_SRC = (
    "'self'", 
    "https://unpkg.com", 
    "https://cdnjs.cloudflare.com", 
    "'unsafe-inline'", 
    "'unsafe-eval'"  # السطر ده هو اللي هيخلي الـ Vue يشتغل
)
CSP_STYLE_SRC = ("'self'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com", "https://unpkg.com", "'unsafe-inline'")
CSP_FONT_SRC = ("'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com")

# إيقاف الحماية الصارمة لنوع المحتوى مؤقتاً لضمان تحميل المكتبات
SECURE_CONTENT_TYPE_NOSNIFF = False
X_FRAME_OPTIONS = "SAMEORIGIN"

# =========================================================
# EMAIL / SMTP CONFIGURATION (via environment / .env)
# =========================================================
EMAIL_BACKEND = os.environ.get('EMAIL_BACKEND', 'django.core.mail.backends.smtp.EmailBackend')
EMAIL_HOST = os.environ.get('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.environ.get('EMAIL_USE_TLS', 'True').lower() in ('true', '1', 'yes')
EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'Redivio ERP')

# =========================================================
# LOGGING (Structured Error Log with Rotation)
# =========================================================
_LOG_DIR = BASE_DIR / "logs"
os.makedirs(_LOG_DIR, exist_ok=True)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{asctime}] {levelname} {name} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "error_file": {
            "level": "ERROR",
            "class": "logging.handlers.RotatingFileHandler",
            "filename": str(_LOG_DIR / "redivio_errors.log"),
            "maxBytes": 5 * 1024 * 1024,
            "backupCount": 3,
            "formatter": "verbose",
        },
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console", "error_file"],
        "level": "WARNING",
    },
    "loggers": {
        "django.request": {
            "handlers": ["error_file", "console"],
            "level": "ERROR",
            "propagate": False,
        },
    },
}

# Fast & clean test database creation directly from current models (bypasses legacy manual migrations)
if "test" in sys.argv:
    class _DisableMigrations(dict):
        def __contains__(self, item):
            return True
        def __getitem__(self, item):
            return None
    MIGRATION_MODULES = _DisableMigrations()