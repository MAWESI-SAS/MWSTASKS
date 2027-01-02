# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Te toca: qué aparece, para quién y cuándo se va."""
import datetime as dt

import pytest
from django.utils import timezone

from plane.db.models import APIToken, Issue, IssueActivity, IssueAssignee, IssueComment, Project, ProjectMember, State

from plane_mawesi import waiting as W
from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.tests.conftest import ADMIN, GUEST, MEMBER, make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def url(workspace):
    return f"/api/mawesi/workspaces/{workspace.slug}/waiting/"


@pytest.fixture
def states(project, workspace):
    new = lambda name, group, n: State.objects.create(name=name, group=group, sequence=n, project=project, workspace=workspace)
    return {"doing": new("In Progress", "started", 1000), "review": new("In Review", "started", 2000),
            "approved": new("Approved", "started", 3000), "done": new("Done", "completed", 4000)}


@pytest.fixture
def bot(member_factory, workspace):
    user, _ = member_factory("backend.ai@x.co", MEMBER)
    APIToken.objects.create(user=user, workspace=workspace, label=TOKEN_LABEL)
    return user


@pytest.fixture
def task(project, workspace):
    def _make(name, state=None, assignees=(), due=None):
        i = Issue.objects.create(name=name, project=project, workspace=workspace, target_date=due, **({"state": state} if state else {}))
        for user in assignees:
            IssueAssignee.objects.create(issue=i, assignee=user, project=project, workspace=workspace)
        return i
    return _make


def mention(user):
    # Tal como lo guarda el editor de Plane.
    return (f'<p>Hola <mention-component id="1" entity_identifier="{user.id}" entity_name="user_mention"></mention-component>, '
            '¿seguimos?</p>')


def say(issue, actor, html="<p>Listo.</p>", days_ago=0):
    c = IssueComment.objects.create(issue=issue, project_id=issue.project_id, workspace_id=issue.workspace_id, actor=actor, comment_html=html)
    IssueComment.objects.filter(pk=c.pk).update(created_at=timezone.now() - dt.timedelta(days=days_ago))
    return c


def seen(client, url):
    """{(grupo, tarea)} de lo que muestra."""
    return {(i["group"], i["name"]) for i in client.get(url).json()["items"]}


def test_una_mencion_espera_hasta_que_respondo(url, task, create_user, member_factory, session_client):
    ana, ana_client = member_factory("ana@x.co", MEMBER)
    t = task("Pregunta")
    asked = say(t, ana, mention(create_user), days_ago=2)
    say(t, ana, "<p>Con eso sigo.</p>", days_ago=1)  # otro comentario de ella no la responde
    d = session_client.get(url).json()
    assert d["counts"] == {"mine": 1, "free": 0}
    item = d["items"][0]
    assert (item["group"], item["name"], item["old"]) == ("ask", "Pregunta", False)
    assert item["comment"]["id"] == str(asked.id) and item["comment"]["actor"] == str(ana.id)
    assert d["people"][str(ana.id)] == {"name": "ana", "avatar_url": None, "is_ai": False}
    assert "seguimos" not in session_client.get(url).content.decode()  # el texto no viaja en la lista
    assert seen(ana_client, url) == set()  # a quien pregunta no le toca

    answer = say(t, create_user, "<p>Sí.</p>")
    assert seen(session_client, url) == set()
    IssueComment.objects.filter(pk=answer.pk).update(deleted_at=timezone.now())  # deshacer la respuesta
    assert seen(session_client, url) == {("ask", "Pregunta")}


def test_plane_guarda_la_mencion_como_la_buscamos(url, task, project, workspace, create_user, member_factory, session_client):
    """Contrato: al guardar un comentario, Plane limpia y reescribe el HTML."""
    _, ana_client = member_factory("ana@x.co", MEMBER)
    t = task("Por la API")
    r = ana_client.post(f"/api/workspaces/{workspace.slug}/projects/{project.id}/issues/{t.id}/comments/", {"comment_html": mention(create_user)}, format="json")
    assert r.status_code == 201, r.content
    assert seen(session_client, url) == {("ask", "Por la API")}


def test_una_mencion_que_no_me_toca(url, task, states, create_user, member_factory, session_client):
    ana, _ = member_factory("ana@x.co", MEMBER)
    say(task("Propia"), create_user, mention(create_user))
    say(task("De otra persona"), ana, mention(ana))
    say(task("Cerrada", states["done"]), ana, mention(create_user))
    gone = say(task("Borrada"), ana, mention(create_user))
    IssueComment.objects.filter(pk=gone.pk).update(deleted_at=timezone.now())
    again = task("Volvieron a preguntar")
    say(again, ana, mention(create_user), days_ago=5)
    say(again, create_user, days_ago=4)
    last = say(again, ana, mention(create_user), days_ago=1)
    d = session_client.get(url).json()
    assert [(i["name"], i["comment"]["id"]) for i in d["items"]] == [("Volvieron a preguntar", str(last.id))]


def test_para_aprobar_y_sin_duenio(url, task, states, bot, create_user, member_factory, session_client):
    ana, ana_client = member_factory("ana@x.co", MEMBER)
    for name, who in {"Mía": [create_user], "De Ana": [ana], "Sin nadie": [], "Solo del bot": [bot]}.items():
        say(task(name, states["review"], who), bot)
    say(task("Habló una persona", states["review"], [create_user]), ana)
    task("Sin comentarios", states["review"], [create_user])
    say(task("En curso", states["doing"], [create_user]), bot)
    assert seen(session_client, url) == {("review", "Mía"), ("free", "Sin nadie"), ("free", "Solo del bot")}
    assert seen(ana_client, url) == {("review", "De Ana"), ("free", "Sin nadie"), ("free", "Solo del bot")}
    d = session_client.get(url).json()
    assert d["counts"] == {"mine": 1, "free": 2} and d["people"][str(bot.id)]["is_ai"]
    mine = next(i for i in d["items"] if i["name"] == "Mía")
    assert mine["approve"] == {"id": str(states["approved"].id), "name": "Approved"}
    assert mine["send_back"] == {"id": str(states["doing"].id), "name": "In Progress"}
    assert next(i for i in d["items"] if i["name"] == "Solo del bot")["assignee_ids"] == [str(bot.id)]

    # Se va cuando cambia el estado, y la de Ana queda sin dueño si ella deja el proyecto.
    Issue.objects.filter(name="Mía").update(state=states["approved"])
    ProjectMember.objects.filter(member=ana).update(is_active=False)
    assert seen(session_client, url) == {("free", "Sin nadie"), ("free", "Solo del bot"), ("free", "De Ana")}


def test_un_proyecto_sin_esos_estados_no_ofrece_la_accion(url, task, project, workspace, bot, create_user, session_client):
    review = State.objects.create(name=" En Revisión ", group="started", project=project, workspace=workspace)
    say(task("Mía", review, [create_user]), bot)
    item = session_client.get(url).json()["items"][0]
    assert item["group"] == "review" and item["approve"] is None and item["send_back"] is None


def test_vencidas(url, task, states, create_user, member_factory, session_client):
    ana, _ = member_factory("ana@x.co", MEMBER)
    day = lambda n: W.today() + dt.timedelta(days=n)
    late = task("Vencida", due=day(-2), assignees=[create_user])
    task("Vence hoy", due=day(0), assignees=[create_user])
    task("De Ana", due=day(-2), assignees=[ana])
    task("Terminada", states["done"], due=day(-2), assignees=[create_user])
    out = task("Ya no es mía", due=day(-2), assignees=[create_user])
    IssueAssignee.objects.filter(issue=out).update(deleted_at=timezone.now())
    d = session_client.get(url).json()
    assert [(i["group"], i["name"], i["comment"]) for i in d["items"]] == [("due", "Vencida", None)]
    word = say(late, ana)
    assert session_client.get(url).json()["items"][0]["comment"]["id"] == str(word.id)
    Issue.objects.filter(pk=late.pk).update(target_date=day(3))
    assert seen(session_client, url) == set()


def test_lo_viejo_va_aparte_y_no_cuenta(url, task, states, bot, create_user, session_client):
    say(task("Hace 30", states["review"], [create_user]), bot, days_ago=W.RECENT_DAYS)
    say(task("Hace 31", states["review"], [create_user]), bot, days_ago=W.RECENT_DAYS + 1)
    say(task("Libre vieja", states["review"]), bot, days_ago=90)
    d = session_client.get(url).json()
    assert [(i["name"], i["old"]) for i in d["items"]] == [("Hace 30", False), ("Hace 31", True), ("Libre vieja", True)]
    assert d["counts"] == {"mine": 1, "free": 0}
    assert session_client.get(url + "?only=counts").json() == {"counts": d["counts"]}


def test_las_del_mismo_dia_van_de_la_mas_nueva_a_la_mas_vieja(url, task, states, bot, create_user, session_client):
    """Antes se ordenaban por el identificador interno: cualquiera podía quedar primera."""
    noon = dt.datetime.combine(W.today() - dt.timedelta(days=2), dt.time(12), W.TZ)
    hours = [3, -2, 5, 0, -4, 1]
    for n in hours:
        c = say(task(f"Entrega {n}", states["review"], [create_user]), bot)
        IssueComment.objects.filter(pk=c.pk).update(created_at=noon + dt.timedelta(hours=n))
        t = task(f"Vencida {n}", states["doing"], [create_user], due=W.today() - dt.timedelta(days=5))
        Issue.objects.filter(pk=t.pk).update(created_at=noon + dt.timedelta(hours=n))  # sin comentarios: por cuándo se creó
    names = [i["name"] for i in session_client.get(url).json()["items"]]
    newest = sorted(hours, reverse=True)
    assert names == [f"Entrega {n}" for n in newest] + [f"Vencida {n}" for n in newest]


def test_la_misma_tarea_puede_esperar_por_dos_cosas(url, task, states, bot, create_user, session_client):
    t = task("Doble", states["review"], [create_user], due=W.today() - dt.timedelta(days=1))
    say(t, bot, mention(create_user), days_ago=1)
    say(t, bot)
    assert seen(session_client, url) == {("ask", "Doble"), ("review", "Doble"), ("due", "Doble")}


def test_una_entrega_que_me_nombra_es_una_sola(url, task, states, bot, create_user, member_factory, session_client):
    _, ana_client = member_factory("ana@x.co", MEMBER)
    say(task("Mía", states["review"], [create_user]), bot, mention(create_user))
    say(task("Sin nadie", states["review"]), bot, mention(create_user))
    assert seen(session_client, url) == {("review", "Mía"), ("review", "Sin nadie")}
    assert seen(ana_client, url) == {("free", "Sin nadie")}


def test_cambiar_el_estado_tambien_contesta(url, task, states, bot, create_user, session_client):
    t = task("Pregunta", states["doing"])
    say(t, bot, mention(create_user), days_ago=1)
    move = lambda who: IssueActivity.objects.create(issue=t, project_id=t.project_id, workspace_id=t.workspace_id, actor=who, verb="updated",
                                                    field="state", old_value="In Progress", new_value="Approved")
    move(bot)
    assert seen(session_client, url) == {("ask", "Pregunta")}  # la movió otra cuenta
    move(create_user)
    assert seen(session_client, url) == set()


def test_no_muestra_proyectos_ajenos(url, workspace, create_user, bot, member_factory):
    ana, client = member_factory("ana@x.co", MEMBER)
    other = Project.objects.create(name="Reservado", identifier="RES", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=other, workspace=workspace, member=create_user, role=ADMIN)
    review = State.objects.create(name="In Review", group="started", project=other, workspace=workspace)
    secret = Issue.objects.create(name="Secreto", project=other, workspace=workspace, state=review, target_date=W.today() - dt.timedelta(days=1))
    IssueAssignee.objects.create(issue=secret, assignee=ana, project=other, workspace=workspace)  # quedó asignada y la sacaron
    say(secret, bot, mention(ana))
    free = Issue.objects.create(name="Secreto libre", project=other, workspace=workspace, state=review)
    say(free, bot)
    r = client.get(url)
    assert r.status_code == 200 and r.json()["items"] == [] and r.json()["counts"] == {"mine": 0, "free": 0}
    # Invitada en el proyecto: tampoco.
    ProjectMember.objects.create(project=other, workspace=workspace, member=ana, role=GUEST)
    assert client.get(url).json()["items"] == []
    ProjectMember.objects.filter(project=other, member=ana).update(role=MEMBER)
    assert seen(client, url) == {("review", "Secreto"), ("due", "Secreto"), ("free", "Secreto libre")}
    Project.objects.filter(pk=other.pk).update(archived_at=timezone.now())
    assert client.get(url).json()["items"] == []


def test_quien_no_es_del_workspace_no_entra(url, member_factory):
    from rest_framework.test import APIClient
    assert APIClient().get(url).status_code == 401
    outsider = APIClient()
    outsider.force_authenticate(user=make_user("afuera@x.co"))
    assert outsider.get(url).status_code == 403
    _, guest = member_factory("invitado@x.co", GUEST)
    assert guest.get(url).status_code == 403


def test_las_consultas_no_crecen(url, task, states, bot, create_user, session_client, django_assert_max_num_queries):
    late = W.today() - dt.timedelta(days=1)
    for n in range(12):
        t = task(f"T{n}", states["review"], [create_user] if n % 2 else [], due=late)
        say(t, bot, mention(create_user), days_ago=1)
        say(t, bot)
    session_client.get(url)
    with django_assert_max_num_queries(17):
        assert len(session_client.get(url).json()["items"]) == 12 + 12 + 6
    with django_assert_max_num_queries(11):
        assert session_client.get(url + "?only=counts").json()["counts"] == {"mine": 24, "free": 6}
