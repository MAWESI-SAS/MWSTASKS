# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Settings de test: los de test de Plane + nuestra app (mismo truco de importación que settings.py)."""
import os

_OURS = os.environ.get("DJANGO_SETTINGS_MODULE", "plane_mawesi.settings_test")
os.environ["DJANGO_SETTINGS_MODULE"] = "plane.settings.test"
try:
    from plane.settings.test import *  # noqa: F401,F403,E402
    from plane.settings.test import INSTALLED_APPS  # noqa: E402
finally:
    os.environ["DJANGO_SETTINGS_MODULE"] = _OURS

INSTALLED_APPS = [*INSTALLED_APPS, "plane_mawesi"]
ROOT_URLCONF = "plane_mawesi.urls"
# Plane arma los links de los avisos con WEB_URL (en prod viene del .env).
WEB_URL = "http://localhost"

if "drf_spectacular" not in INSTALLED_APPS:
    INSTALLED_APPS.append("drf_spectacular")
# Headers del límite del token también en las rutas de la web (ver tokens.py).
MIDDLEWARE = [*MIDDLEWARE, "plane_mawesi.tokens.RateLimitHeadersMiddleware"]  # noqa: F405
# Rutas de la API sin la barra final, sin redirigir (ver slashes.py): antes de CommonMiddleware (APPEND_SLASH).
_common = MIDDLEWARE.index("django.middleware.common.CommonMiddleware")
MIDDLEWARE = [*MIDDLEWARE[:_common], "plane_mawesi.slashes.SlashlessApiMiddleware", *MIDDLEWARE[_common:]]
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_SCHEMA_CLASS": "plane_mawesi.apidocs.SafeAutoSchema"}  # noqa: F405
from plane_mawesi.apidocs_settings import SPECTACULAR_SETTINGS  # noqa: E402,F401

from plane_mawesi.mail import own_mail  # noqa: E402

TEMPLATES = own_mail(TEMPLATES)  # noqa: F405
