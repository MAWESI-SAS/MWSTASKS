# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Los correos de MWSTASKS: la marca, los textos y el idioma de quien los recibe, en vez de los de Plane.

Plane arma cada correo con `render_to_string("emails/…")` y con el asunto escrito en el código. Acá no se toca ninguna de
esas tareas:

- `templates/` tiene una plantilla con el mismo nombre que cada una de Plane, y va primero en `TEMPLATES` (`own_mail`).
- `tags.py` da los textos (`texts.py`) en el idioma del perfil de quien recibe. Sin perfil (una invitación): español.
- `backend.py` es el `EMAIL_BACKEND`: antes de enviar, pone el asunto que trae la plantilla.

Sin imágenes: MWSTASKS se ve solo por la red privada y desde un correo no cargarían.
"""
from pathlib import Path

DIR = Path(__file__).resolve().parent / "templates"
BACKEND = "plane_mawesi.mail.backend.EmailBackend"


def own_mail(templates):
    """`TEMPLATES` de Plane con nuestras plantillas primero: Django busca en `DIRS` en orden, antes que en las apps."""
    first, *rest = templates
    options = first.get("OPTIONS", {})
    libraries = {**options.get("libraries", {}), "mawesi_mail": "plane_mawesi.mail.tags"}
    return [{**first, "DIRS": [str(DIR), *first["DIRS"]], "OPTIONS": {**options, "libraries": libraries}}, *rest]
