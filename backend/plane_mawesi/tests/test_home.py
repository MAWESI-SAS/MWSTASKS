# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Inicio: tareas que se movieron, quién las tuvo cada día y las asignadas."""
import datetime as dt
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone

from plane.db.models import APIToken, Issue, IssueActivity, IssueAssignee, Project, ProjectMember, State

from plane_mawesi import home as H
from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.recurrence import today
from plane_mawesi.sla import Calendar
from plane_mawesi.tests.conftest import ADMIN, GUEST, MEMBER, make_user
from plane_mawesi.trip import Event

CAL = Calendar()
WED = dt.date(2026, 10, 21)
at = lambda day, hour=10: dt.datetime(2026, 10, day, hour, tzinfo=ZoneInfo(CAL.tz))


def test_dias_habiles_mas_hoy():
    # El lunes 12 de octubre fue festivo en Colombia.
    assert [d.day for d in H.last_days(dt.date(2026, 10, 14), CAL, 5)] == [7, 8, 9, 13, 14]
    # Un domingo se ve igual: hoy siempre es el último día.
    assert [d.day for d in H.last_days(dt.date(2026, 10, 18), CAL, 3)] == [15, 16, 18]


def test_quien_la_tenia_al_terminar_cada_dia():
    days = H.last_days(WED, CAL, 5)  # jue 15, vie 16, lun 19, mar 20, mié 21
    run = lambda *events, end=None: H.path([Event(*e) for e in events], days, CAL, end)
    assert run((at(16), "ana"), (at(16, 12), "bot"), (at(20), "beto")) == [None, "bot", "bot", "beto", "beto"]
    assert run((at(1), "ana")) == ["ana"] * 5  # la tenía desde antes
    assert run((at(17), "ana"), (at(15), "bot")) == ["bot", "bot", "ana", "ana", "ana"]  # el sábado se ve el lunes
    assert run((at(15), "ana"), (at(19), "bot"), end=at(19)) == ["ana", "ana", "bot", None, None]  # cerrada el lunes
    assert run() == [None] * 5


def test_primero_las_propias_despues_las_que_cambiaron_de_manos():
    tasks = H.moved([("sola", at(21, 17), "ana"), ("relevo", at(15), "ana"), ("relevo", at(16), "bot"),
                     ("cerrada", at(21, 18), "ana"), ("cerrada", at(21, 18), "bot"), ("propia", at(14), "yo")])
    assert H.pick(tasks, "yo", {"sola", "relevo", "propia"}, set()) == ["propia", "relevo", "cerrada", "sola"]
    assert H.pick(tasks, "yo", {"sola"}, set(), 1) == ["propia"]
    # El celular tiene su propia cuota, en el mismo orden: las que ya entraban no se repiten.
    assert H.pick(tasks, "yo", {"sola"}, {"cerrada", "sola"}, 1) == ["propia", "cerrada"]
    assert H.pick(tasks, "yo", {"sola"}, {"propia", "sola"}, 1) == ["propia"]


def test_cuales_tienen_linea_en_el_celular():
    days = H.last_days(WED, CAL, 7)  # los últimos 3: lun 19, mar 20, mié 21
    for end in (None, at(16, 23), at(17), at(19), at(21)):  # la cerrada el sábado 17 se ve el lunes
        in_phone = any(H.path([Event(at(1), "ana")], days, CAL, end)[-H.PHONE_DAYS:])
        assert H.shows(end, days, CAL) == in_phone, end
    assert not H.shows(at(16, 23), days, CAL) and H.shows(at(17), days, CAL)


@pytest.fixture
def url(workspace):
    return f"/api/mawesi/workspaces/{workspace.slug}/home/"


def move(issue, actor, state=None, days_ago=0):
    row = IssueActivity.objects.create(issue=issue, project_id=issue.project_id, workspace_id=issue.workspace_id, verb="updated",
                                       field="state", actor=actor, old_value="Backlog", new_value=state or "Doing")
    IssueActivity.objects.filter(pk=row.pk).update(created_at=timezone.now() - dt.timedelta(days=days_ago))


@pytest.mark.django_db
def test_inicio_por_la_api(url, issue, project, workspace, create_user, member_factory, session_client):
    bot, _ = member_factory("backend.ai@x.co", MEMBER)
    APIToken.objects.create(user=bot, workspace=workspace, label=TOKEN_LABEL)
    done = State.objects.create(name="Done", group="completed", project=project, workspace=workspace)
    Issue.objects.filter(pk=issue.pk).update(created_by=create_user, created_at=timezone.now() - dt.timedelta(days=40), priority="high")
    issue.refresh_from_db()
    move(issue, bot)
    closed = Issue.objects.create(name="Cerrada", project=project, workspace=workspace, state=done)
    Issue.objects.filter(pk=closed.pk).update(created_by=create_user)  # sin sesión, Plane lo deja vacío
    quiet = Issue.objects.create(name="Quieta", project=project, workspace=workspace, priority="urgent")
    Issue.objects.filter(pk=quiet.pk).update(created_at=timezone.now() - dt.timedelta(days=40), created_by=create_user)
    for i in (issue, closed, quiet):
        IssueAssignee.objects.create(issue=i, assignee=create_user, project=project, workspace=workspace)

    d = session_client.get(url).json()
    assert len(d["days"]) == H.DAYS and (d["moved"], d["finished"]) == (2, 1)
    tasks = {t["name"]: t for t in d["tasks"]}
    assert set(tasks) == {"Tarea", "Cerrada"}  # la quieta no se movió
    # Vieja, pero dice quién la tenía antes de esta semana.
    assert tasks["Tarea"]["path"] == [str(create_user.id)] * (H.DAYS - 1) + [str(bot.id)]
    assert d["people"][str(bot.id)]["is_ai"] and str(create_user.id) in d["people"]
    # Las asignadas y abiertas, por prioridad.
    assert [t["name"] for t in d["mine"]] == ["Quieta", "Tarea"] and d["mine_total"] == 2
    assert d["mine"][1]["key"] == f"CON-{issue.sequence_id}"


@pytest.mark.django_db
def test_al_celular_le_llegan_tareas_que_si_puede_mostrar(url, project, workspace, create_user, member_factory, session_client):
    """Quien cerró casi todo hace días veía 2 líneas: se elegían 9 entre 7 días y en el celular entran 3."""
    ana, _ = member_factory("ana@x.co", MEMBER)
    done = State.objects.create(name="Done", group="completed", project=project, workspace=workspace)
    long_ago = H.start_of(H.last_days(today(), CAL), CAL) + dt.timedelta(hours=1)
    def make(name, who, **extra):
        i = Issue.objects.create(name=name, project=project, workspace=workspace, **extra)
        Issue.objects.filter(pk=i.pk).update(created_by=who, **({"created_at": long_ago, "completed_at": long_ago} if extra else {}))
    for n in range(H.MAX_TASKS):
        make(f"Cerrada por mí {n}", create_user, state=done)
    for n in range(H.MAX_TASKS + 2):
        make(f"De Ana {n}", ana)
    d = session_client.get(url).json()
    assert [t["yours"] for t in d["tasks"]] == [True] * H.MAX_TASKS  # en el computador, las de siempre
    assert not any(any(t["path"][-H.PHONE_DAYS:]) for t in d["tasks"])  # y ninguna se ve en el celular
    assert len(d["more"]) == H.MAX_TASKS and all(t["path"][-1] == str(ana.id) and not t["yours"] for t in d["more"])
    assert d["moved"] == 2 * H.MAX_TASKS + 2


@pytest.mark.django_db
def test_no_muestra_proyectos_ajenos(url, issue, workspace, create_user, member_factory):
    other = Project.objects.create(name="Reservado", identifier="RES", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=other, workspace=workspace, member=create_user, role=ADMIN)
    secret = Issue.objects.create(name="Secreto", project=other, workspace=workspace, created_by=create_user)
    ana, client = member_factory("ana@x.co", MEMBER)
    move(issue, ana)
    move(secret, create_user)
    IssueAssignee.objects.create(issue=secret, assignee=ana, project=other, workspace=workspace)  # quedó asignada y la sacaron
    r = client.get(url)
    assert r.status_code == 200 and "Secreto" not in r.content.decode()
    assert (r.json()["moved"], r.json()["mine_total"]) == (1, 0)
    # Invitada en el proyecto: miembro del workspace, pero no ve las tareas de los demás.
    ProjectMember.objects.filter(project=issue.project, member=ana).update(role=GUEST)
    assert client.get(url).json()["tasks"] == []


@pytest.mark.django_db
def test_quien_no_es_del_workspace_no_entra(url, issue, member_factory):
    from rest_framework.test import APIClient
    outsider = APIClient()
    outsider.force_authenticate(user=make_user("afuera@x.co"))
    assert outsider.get(url).status_code == 403
    _, guest = member_factory("invitado@x.co", GUEST)
    assert guest.get(url).status_code == 403


@pytest.mark.django_db
def test_las_consultas_no_crecen_con_las_tareas(url, project, workspace, create_user, session_client, django_assert_max_num_queries):
    for n in range(20):
        i = Issue.objects.create(name=f"T{n}", project=project, workspace=workspace, created_by=create_user)
        move(i, create_user)
        IssueAssignee.objects.create(issue=i, assignee=create_user, project=project, workspace=workspace)
    session_client.get(url)
    with django_assert_max_num_queries(18):
        d = session_client.get(url).json()
    assert len(d["tasks"]) == H.MAX_TASKS and d["more"] == [] and len(d["mine"]) == 6 and d["mine_total"] == 20
