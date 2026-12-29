# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Convertir HTML al documento del editor: el servidor `live` se simula."""
import json

import pytest
import requests
from rest_framework.test import APIClient

from plane.bgtasks.page_version_task import track_page_version
from plane.db.models import APIToken, Page, PageVersion

from plane_mawesi.tests.conftest import GUEST, MEMBER

DOC = {"description_binary": "QUJD", "description_json": {"type": "doc"}}


@pytest.fixture
def live(mocker, settings):
    settings.LIVE_URL, settings.LIVE_SERVER_SECRET_KEY = None, "clave-live"
    r = mocker.Mock(status_code=200)
    r.json.return_value = DOC
    r.raise_for_status.side_effect = lambda: None if r.status_code < 400 else (_ for _ in ()).throw(requests.HTTPError())
    post = mocker.patch("plane_mawesi.views.pages.requests.post", return_value=r)
    post.answer = r
    return post


def url(ws):
    return f"/api/mawesi/workspaces/{ws.slug}/pages/convert/"


@pytest.mark.django_db
class TestConvertirPagina:
    def test_con_token_habla_con_live_con_la_clave(self, member_factory, workspace, live):
        user, _ = member_factory("ana@example.com", MEMBER)
        c = APIClient()
        c.credentials(HTTP_X_API_KEY=APIToken.objects.create(user=user, label="t").token)
        r = c.post(url(workspace), {"description_html": "<p>Hola</p>"}, format="json")
        assert r.status_code == 200 and r.json() == {"description_html": "<p>Hola</p>", **DOC}
        (target,), kw = live.call_args
        assert target == "http://live:3000/live/convert-document/"
        assert kw["headers"] == {"live-server-secret-key": "clave-live"} and kw["json"]["variant"] == "document"
        assert "clave-live" not in r.content.decode()

    def test_sin_sesion_o_invitado_no_entra(self, member_factory, workspace, live):
        _, guest = member_factory("guest@example.com", GUEST)
        assert APIClient().post(url(workspace), {"description_html": "<p>x</p>"}, format="json").status_code == 401
        assert guest.post(url(workspace), {"description_html": "<p>x</p>"}, format="json").status_code == 403
        assert not live.called

    @pytest.mark.parametrize("body", [{}, {"description_html": ""}, {"description_html": "texto"}, {"description_html": 5}])
    def test_sin_html_es_400(self, member_factory, workspace, live, body):
        _, c = member_factory("ana@example.com", MEMBER)
        assert c.post(url(workspace), body, format="json").status_code == 400
        assert not live.called

    def test_fallas_de_live(self, member_factory, workspace, live):
        _, c = member_factory("ana@example.com", MEMBER)
        send = lambda: c.post(url(workspace), {"description_html": "<p>x</p>"}, format="json").status_code
        live.answer.status_code = 413
        assert send() == 413
        live.answer.status_code = 401
        assert send() == 502
        live.side_effect = requests.ConnectionError("sin red")
        assert send() == 502


@pytest.mark.django_db
def test_se_guarda_el_historial_de_versiones(workspace, create_user):
    """La tarea de Plane lee `page.description`, que no existe en 1.5 (ver apps.py)."""
    page = Page.objects.create(workspace=workspace, owned_by=create_user, name="Guía",
                               description_html="<p>uno</p>", description_json={"type": "doc"})
    track_page_version(str(page.id), json.dumps({"description_html": "<p></p>"}), str(create_user.id))
    version = PageVersion.objects.get(page=page)
    assert version.description_html == "<p>uno</p>" and version.description_json == {"type": "doc"}
    Page.objects.filter(pk=page.pk).update(description_html="<p>dos</p>")
    track_page_version(str(page.id), json.dumps({"description_html": "<p>uno</p>"}), str(create_user.id))
    assert PageVersion.objects.get(page=page).description_html == "<p>dos</p>"  # misma persona, menos de 10 min
