# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Recorrido de una tarea: por quiénes pasó y cuánto tiempo."""
import datetime as dt
from zoneinfo import ZoneInfo

import pytest

from plane.db.models import APIToken, Issue, IssueActivity, State

from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.models import Worklog
from plane_mawesi.sla import Calendar
from plane_mawesi.tests.conftest import GUEST, MEMBER
from plane_mawesi.trip import Event, trip

MON = dt.datetime(2026, 10, 19, 8, 0, tzinfo=ZoneInfo("America/Bogota"))  # lunes hábil
at = lambda hours=0, **kw: MON + dt.timedelta(hours=hours, **kw)


def run(*events, end=at(9)):
    out = trip([Event(*e) for e in events], first_state="Todo", end=end, cal=Calendar())
    return [(s["user_id"], s["state"], s["minutes"]) for s in out]


def test_un_tramo_por_cada_cambio_de_manos():
    assert run((at(0), "ana"), (at(2), "bot", "Doing"), (at(5), "bot", "Review"), (at(6), "ana")) == [
        ("ana", "Todo", 120), ("bot", "Review", 240), ("ana", "Review", 180)]


def test_los_eventos_llegan_en_cualquier_orden_y_solo_cuentan_minutos_habiles():
    assert run((at(9), "bot", "Doing"), (at(0), "ana"), end=at(25)) == [("ana", "Todo", 540), ("bot", "Doing", 120)]


def test_dos_responsables_a_la_vez_no_hacen_un_tramo_vacio():
    assert [u for u, *_ in run((at(0), "ana"), (at(1), "beto"), (at(1), "bot"))] == ["ana", "bot"]
    # Quien creó la tarea se ve aunque la haya pasado en el momento.
    assert [u for u, *_ in run((at(0), "ana"), (at(0, seconds=1), "bot"))] == ["ana", "bot"]
    # Y si entre medio no quedó nadie, los dos tramos de la misma persona son uno.
    assert run((at(0), "eva"), (at(1), "ana"), (at(2), "beto"), (at(2, seconds=5), "ana", "Done")) == [
        ("eva", "Todo", 60), ("ana", "Done", 480)]


def test_una_accion_despues_de_terminar_no_da_tiempo_negativo():
    assert run((at(0), "ana"), (at(8), "bot"), end=at(3)) == [("ana", "Todo", 480), ("bot", "Todo", 0)]


def test_sin_eventos_no_hay_recorrido():
    assert run() == []


@pytest.fixture
def url(issue):
    return f"/api/mawesi/workspaces/{issue.workspace.slug}/projects/{issue.project_id}/issues/{issue.id}/trip/"


def log(issue, when, **kw):
    row = IssueActivity.objects.create(issue=issue, project_id=issue.project_id, workspace_id=issue.workspace_id, verb="updated", **kw)
    IssueActivity.objects.filter(pk=row.pk).update(created_at=when)


@pytest.mark.django_db
def test_recorrido_por_la_api(issue, url, create_user, member_factory, session_client, workspace, project):
    bot, _ = member_factory("backend.ai@x.co", MEMBER)
    ana, _ = member_factory("ana@x.co", MEMBER)
    APIToken.objects.create(user=bot, workspace=workspace, label=TOKEN_LABEL, is_active=False)
    doing = State.objects.create(name="Doing", group="started", project=project, workspace=workspace)
    Issue.objects.filter(pk=issue.pk).update(created_by=create_user, created_at=at(0), state=doing)
    log(issue, at(1), field="assignees", actor=create_user, new_value="backend.ai", new_identifier=bot.id)
    log(issue, at(2), field="assignees", actor=create_user, old_value="backend.ai", old_identifier=bot.id)  # deja de serlo: no cuenta
    log(issue, at(3), field="state", actor=bot, old_value="Backlog", new_value="Doing", new_identifier=doing.id)
    log(issue, at(4), field="comment", actor=ana, new_value="opino")  # opinar no es tener la tarea
    hours = Worklog.objects.create(issue=issue, project=project, workspace=workspace, member=ana, duration_minutes=30, date=MON.date())
    Worklog.objects.filter(pk=hours.pk).update(created_at=at(5))

    r = session_client.get(url)
    assert r.status_code == 200
    d = r.json()
    assert [(s["user_id"], s["state"], s["group"]) for s in d["segments"]] == [
        (str(create_user.id), "Backlog", "backlog"), (str(bot.id), "Doing", "started"), (str(ana.id), "Doing", "started")]
    assert [s["minutes"] for s in d["segments"][:2]] == [60, 240]
    assert d["people"][str(bot.id)]["is_ai"] and not d["people"][str(ana.id)]["is_ai"]
    assert d["agents"] == [str(bot.id)] and d["day_minutes"] == 600


@pytest.mark.django_db
def test_una_tarea_terminada_no_sigue_sumando(issue, url, create_user, session_client, workspace, project):
    done = State.objects.create(name="Done", group="completed", project=project, workspace=workspace)
    Issue.objects.filter(pk=issue.pk).update(created_by=create_user, created_at=at(0), completed_at=at(2), state=done)
    assert session_client.get(url).json()["segments"][0]["minutes"] == 120


@pytest.mark.django_db
def test_solo_lo_ve_quien_ve_el_proyecto(url, member_factory, issue):
    _, guest = member_factory("invitado@x.co", GUEST)
    assert guest.get(url).status_code == 403
    _, member = member_factory("miembro@x.co", MEMBER)
    assert member.get(url).status_code == 200
    assert member.get(url.replace(str(issue.id), "00000000-0000-0000-0000-000000000000")).status_code == 404


@pytest.mark.django_db
def test_las_consultas_no_crecen_con_el_historial(issue, url, session_client, create_user, django_assert_max_num_queries):
    for n in range(40):
        log(issue, at(n), field="state", actor=create_user, old_value="Backlog", new_value="Backlog")
    session_client.get(url)
    with django_assert_max_num_queries(14):
        assert session_client.get(url).status_code == 200
