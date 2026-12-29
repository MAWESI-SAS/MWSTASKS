# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Páginas: pasa HTML al documento del editor, para escribir una Página con un token (`mws page-write`).

El editor de la web no lee `description_html`: lee `description_binary`. Quien convierte uno en otro es el servidor
`live` de Plane, que desde v1.5 solo atiende a la API (clave compartida). Esta ruta pone delante el token o la sesión.
No guarda nada: se guarda con PATCH …/pages/{id}/description/, que es de Plane y aplica sus permisos.
"""
import requests
from django.conf import settings
from rest_framework import status
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission
from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.utils.exception_logger import log_exception

# Nombre del servicio en la red del compose oficial. LIVE_BASE_URL (de Plane) lo cambia.
DEFAULT_LIVE_URL = "http://live:3000/live/"
TIMEOUT = (5, 30)


class PageConvertEndpoint(PlaneSessionAPIView):
    """POST {description_html} → {description_html, description_binary, description_json}."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        html = request.data.get("description_html")
        if not isinstance(html, str) or "<" not in html or ">" not in html:
            return Response({"error": "Falta `description_html` con HTML."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            r = requests.post(
                (settings.LIVE_URL or DEFAULT_LIVE_URL).rstrip("/") + "/convert-document/",
                json={"description_html": html, "variant": "document"},
                headers={"live-server-secret-key": settings.LIVE_SERVER_SECRET_KEY or ""},
                timeout=TIMEOUT,
            )
            if r.status_code == status.HTTP_413_REQUEST_ENTITY_TOO_LARGE:
                return Response({"error": "El contenido es demasiado grande para el editor de Plane."},
                                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
            r.raise_for_status()
            doc = r.json()
            return Response({"description_html": html, "description_binary": doc["description_binary"],
                             "description_json": doc["description_json"]})
        except (requests.RequestException, ValueError, KeyError) as e:
            log_exception(e)
            return Response({"error": "El editor de Plane no pudo convertir el contenido. Probá de nuevo."},
                            status=status.HTTP_502_BAD_GATEWAY)
