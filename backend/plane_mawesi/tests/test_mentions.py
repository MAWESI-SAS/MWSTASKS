# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
""""@Nombre" de un empleado AI: cuándo se vuelve mención y cuándo el texto queda como está."""
import re
import time

import pytest

from plane.db.models import APIToken, IssueComment, Project, ProjectMember

from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.mentions import Member, link
from plane_mawesi.tests.conftest import GUEST, MEMBER, make_user
from plane_mawesi.views import agent_status as view

TEAM = [
    Member("1", "Ana Rojas", "ana.rojas", False),
    Member("2", "CARLOS ANDRÉS PÉREZ GIL", "carlos", False),
    Member("3", "Ana Vega", "ana.vega", True),
    Member("4", "Luz Marina", "luz", False),
    Member("5", "Vega Código", "vega", True),
]
SAME = None  # queda letra por letra igual


@pytest.mark.parametrize("html, expected", [
    ("<p>@Ana Rojas, ¿seguimos?</p>", "<p>[1], ¿seguimos?</p>"),
    ("<p>@ana rojas</p>", "<p>[1]</p>"),
    ("<p>@ana.rojas mira</p>", "<p>[1] mira</p>"),
    ("<p>@Carlos Pérez listo</p>", "<p>[2] listo</p>"),
    ("<p>@Carlos Andres Perez Gil Listo</p>", "<p>[2] Listo</p>"),
    ("<p>@Carlos: listo</p>", "<p>[2]: listo</p>"),
    ("<p>@Luz Marina Revisa esto</p>", "<p>[4] Revisa esto</p>"),
    ("<p>(@luz) y <strong>@Luz</strong>.</p>", "<p>([4]) y <strong>[4]</strong>.</p>"),
    ("<p>@Pedro, @luz, @luz</p>", "<p>@Pedro, [4], [4]</p>"),
    ("<p>@Ana revisa</p>", SAME),  # Ana Rojas o la empleada AI Ana Vega
    ("<p>@Ana Vega y @Vega Código</p>", SAME),  # mencionar a un empleado AI no le avisa a nadie
    ("<p>@Carlos Gómez</p>", SAME),  # otro Carlos
    ("<p>@Gil y @luz2 y @luz_x y @Luz-Marina</p>", SAME),
    ("<p>luz@luz.co, https://x.co/@luz y @ luz</p>", SAME),
    ('<p><code>@luz</code> <a href="x">@luz</a></p><pre><code>@luz</code></pre>', SAME),
    ('<p><mention-component entity_identifier="9"></mention-component></p>', SAME),
    ("", SAME), ("@", SAME), ("<p>&lt;@&gt; 5 &lt; 6</p>", SAME),
])
def test_a_quien_nombra(html, expected):
    out = re.sub(r'<mention-component id="[0-9a-f-]{36}" entity_identifier="(\d)" entity_name="user_mention"></mention-component>',
                 r"[\1]", link(html, TEAM))
    assert out == (html if expected is SAME else expected)


def test_un_comentario_enorme_no_frena_el_servidor():
    start = time.perf_counter()
    for html in ("<" * 200_000, "@" * 200_000, "<p>" + "@luz " * 20_000 + "</p>", "<p>" + "@Ana-" * 20_000 + "</p>", "a." * 100_000 + "@luz"):
        link(html, TEAM * 10)
    assert time.perf_counter() - start < 10


@pytest.fixture
def bot(member_factory, workspace):
    user, client = member_factory("backend.ai@x.co", MEMBER)
    APIToken.objects.create(user=user, workspace=workspace, label=TOKEN_LABEL)
    return client


@pytest.fixture
def ana(member_factory):
    user, client = member_factory("ana@x.co", MEMBER)
    user.first_name, user.last_name = "Ana", "Rojas"
    user.save()
    return user, client


def url(issue, prefix="/api/", kind="issues"):
    return f"{prefix}workspaces/{issue.workspace.slug}/projects/{issue.project_id}/{kind}/{issue.id}/comments/"


def saved():
    return IssueComment.objects.latest("created_at").comment_html


TEXT = "<p>@Ana Rojas, ¿lo publico?</p>"


@pytest.mark.django_db
def test_la_mencion_queda_guardada_y_le_toca(issue, bot, ana):
    user, client = ana
    r = bot.post(url(issue), {"comment_html": TEXT}, format="json")
    assert r.status_code == 201, r.content
    assert f'entity_identifier="{user.id}"' in saved() and "¿lo publico?" in saved() and "@Ana" not in saved()
    d = client.get(f"/api/mawesi/workspaces/{issue.workspace.slug}/waiting/").json()
    assert [(i["group"], i["id"]) for i in d["items"]] == [("ask", str(issue.id))]


@pytest.mark.django_db
@pytest.mark.parametrize("kind", ["issues", "work-items"])
def test_por_la_api_publica_tambien(issue, bot, ana, kind):
    assert bot.post(url(issue, "/api/v1/", kind), {"comment_html": TEXT}, format="json").status_code == 201
    assert f'entity_identifier="{ana[0].id}"' in saved()


@pytest.mark.django_db
def test_lo_que_escribe_una_persona_no_se_toca(issue, bot, ana, session_client):
    assert session_client.post(url(issue), {"comment_html": TEXT}, format="json").status_code == 201
    assert "@Ana Rojas" in saved() and "mention-component" not in saved()


@pytest.mark.django_db
def test_solo_personas_activas_de_ese_proyecto(issue, bot, ana, workspace):
    other = Project.objects.create(name="Otro", identifier="OTR", workspace=workspace)
    outsider = make_user("pablo@x.co")
    ProjectMember.objects.create(project=other, workspace=workspace, member=outsider, role=MEMBER)
    ProjectMember.objects.filter(member=ana[0]).update(is_active=False)
    bot.post(url(issue), {"comment_html": "<p>@Ana Rojas y @pablo</p>"}, format="json")
    assert "mention-component" not in saved()


@pytest.mark.django_db
def test_si_algo_falla_el_comentario_se_publica_como_llego(issue, bot, ana, monkeypatch):
    def broken(*_):
        raise RuntimeError("x")
    monkeypatch.setattr(view, "link", broken)
    assert bot.post(url(issue), {"comment_html": TEXT}, format="json").status_code == 201
    assert "@Ana Rojas" in saved()


@pytest.mark.django_db
def test_un_formulario_y_un_pedido_sin_texto_siguen_como_en_plane(issue, bot, ana):
    assert bot.post(url(issue), {"comment_html": TEXT}, format="multipart").status_code == 201
    assert "@Ana Rojas" in saved()
    assert bot.post(url(issue), {"comment_html": None}, format="json").status_code < 500
    assert bot.post(url(issue), [1], format="json").status_code in (201, 400, 500)


@pytest.mark.django_db
def test_los_permisos_los_sigue_poniendo_plane(issue, bot, ana):
    stranger = make_user("fuera@x.co")
    bot.handler._force_user = stranger
    assert bot.post(url(issue), {"comment_html": TEXT}, format="json").status_code == 403
    assert not IssueComment.objects.exists()
