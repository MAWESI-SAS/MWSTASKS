# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Una respuesta de error no se comparte entre pedidos (ver responses.py)."""
import importlib
import pkgutil

import pytest
from django.conf import settings
from django.test import Client
from rest_framework.response import Response

from plane_mawesi import views
from plane_mawesi.responses import fixed_error
from plane_mawesi.tests.conftest import make_user


def test_cada_llamada_arma_una_respuesta_nueva():
    build = fixed_error("No existe.", 404)
    a, b = build(), build()
    assert a is not b and a.data is not b.data
    assert (a.status_code, a.data) == (404, {"error": "No existe."})


def test_ninguna_vista_guarda_una_respuesta_en_el_modulo():
    compartidas = [f"{m.name}.{k}" for m in pkgutil.iter_modules(views.__path__)
                   for k, v in vars(importlib.import_module(f"{views.__name__}.{m.name}")).items() if isinstance(v, Response)]
    assert compartidas == []


@pytest.mark.django_db
def test_la_cookie_de_uno_no_le_llega_a_otro(workspace, project):
    url = f"/api/mawesi/workspaces/{workspace.slug}/projects/{project.id}/worklogs/totals/"
    vencida = Client()  # sesión que ya no existe: Django le manda borrar la cookie
    vencida.force_login(make_user("ana@example.com"))
    vencida.session.flush()
    vencida.get(url)
    otra = Client()
    otra.force_login(make_user("beto@example.com"))
    r = otra.get(url)
    assert r.status_code == 403 and settings.SESSION_COOKIE_NAME not in r.cookies
    assert otra.get("/api/users/me/").status_code == 200
