# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Purga nocturna: lo borrado hace más de HARD_DELETE_AFTER_DAYS se elimina, y las horas quedan (ver purge.py)."""
import datetime as dt

import pytest
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from plane.bgtasks.deletion_task import hard_delete, soft_delete_related_objects
from plane.db.models import Issue, IssueActivity, IssueComment, Page, State

from plane_mawesi import purge
from plane_mawesi.models import Worklog

OLD = dt.timedelta(days=61)


def make_issue(project, name, **extra):
    issue = Issue.objects.create(name=name, project=project, workspace=project.workspace, **extra)
    # Lo que deja Plane al crear una tarea por la web o la API.
    IssueActivity.objects.create(issue=issue, project=project, workspace=project.workspace, verb="created", comment="created the issue")
    return issue


def log(issue, user, minutes=60):
    return Worklog.objects.create(issue=issue, project=issue.project, workspace=issue.workspace, member=user,
                                  duration_minutes=minutes, date=timezone.now().date())


def expire(*issues):
    Issue.all_objects.filter(pk__in=[i.pk for i in issues]).update(deleted_at=timezone.now() - OLD)


def report(client, workspace, **params):
    r = client.get(f"/api/mawesi/workspaces/{workspace.slug}/worklogs/report/", params)
    assert r.status_code == 200, r.data
    return r.data


def delete_one(client, workspace, project, issue):
    """Borra por la API y corre lo que Plane encola (en las pruebas no hay worker)."""
    r = client.delete(f"/api/workspaces/{workspace.slug}/projects/{project.id}/issues/{issue.id}/")
    assert r.status_code == 204, r.data
    soft_delete_related_objects("db", "issue", issue.pk)


def delete_bulk(client, workspace, project, issues):
    r = client.delete(f"/api/workspaces/{workspace.slug}/projects/{project.id}/bulk-delete-issues/",
                      {"issue_ids": [str(i.id) for i in issues]}, format="json")
    assert r.status_code == 200, r.data


@pytest.mark.django_db
class TestHorasDeTareasBorradas:
    def test_siguen_en_el_reporte_igual_por_los_dos_caminos(self, session_client, workspace, project, create_user):
        a, b = make_issue(project, "De a una"), make_issue(project, "En grupo")
        log(a, create_user, 30), log(b, create_user, 45)
        delete_one(session_client, workspace, project, a)
        delete_bulk(session_client, workspace, project, [b])
        data = report(session_client, workspace)
        assert data["total_minutes"] == 75
        assert {(r["issue_name"], r["issue_sequence"], r["issue_deleted"]) for r in data["rows"]} == {
            ("De a una", a.sequence_id, True), ("En grupo", b.sequence_id, True)}

    def test_despues_de_la_purga_quedan_con_nombre_y_numero(self, session_client, workspace, project, create_user):
        a, b, viva = make_issue(project, "De a una"), make_issue(project, "En grupo"), make_issue(project, "Viva")
        for i, minutes in ((a, 30), (b, 45), (viva, 5)):
            log(i, create_user, minutes)
        numbers = {"De a una": a.sequence_id, "En grupo": b.sequence_id, "Viva": viva.sequence_id}
        delete_one(session_client, workspace, project, a)
        delete_bulk(session_client, workspace, project, [b])
        expire(a, b)
        purge.run()
        assert set(Issue.all_objects.filter(project=project).values_list("name", flat=True)) == {"Viva"}
        data = report(session_client, workspace)
        assert data["total_minutes"] == 80
        assert {r["issue_name"]: r["issue_sequence"] for r in data["rows"]} == numbers
        assert {r["issue_name"]: r["issue_deleted"] for r in data["rows"]} == {"De a una": True, "En grupo": True, "Viva": False}
        summary = session_client.get(f"/api/mawesi/workspaces/{workspace.slug}/worklogs/summary/", {"by": "module"}).data
        assert summary["total_minutes"] == 80


@pytest.mark.django_db
class TestPurga:
    def test_termina_y_llega_a_lo_que_sigue_a_las_tareas(self, project, create_user):
        """Con la purga de Plane sola, el historial de la tarea la frena y no se elimina nada de lo que sigue."""
        issue = make_issue(project, "Vieja")
        comment = IssueComment.objects.create(issue=issue, project=project, workspace=project.workspace, comment_html="<p>x</p>")
        IssueActivity.objects.create(issue=issue, project=project, workspace=project.workspace, verb="created",
                                     field="comment", issue_comment=comment)
        state = State.objects.create(name="Vieja", group="unstarted", project=project, workspace=project.workspace)
        State.all_objects.filter(pk=state.pk).update(deleted_at=timezone.now() - OLD)
        expire(issue)
        purge.run()
        connection.check_constraints()
        assert not Issue.all_objects.filter(pk=issue.pk).exists()
        assert not State.all_objects.filter(pk=state.pk).exists()
        assert not IssueActivity.all_objects.filter(issue_id=issue.pk).exists()

    def test_comentario_vencido_de_una_tarea_viva(self, project):
        """El historial de la tarea viva queda; solo se suelta del comentario eliminado."""
        issue = make_issue(project, "Viva")
        comment = IssueComment.objects.create(issue=issue, project=project, workspace=project.workspace, comment_html="<p>x</p>")
        row = IssueActivity.objects.create(issue=issue, project=project, workspace=project.workspace, verb="created",
                                           field="comment", issue_comment=comment)
        IssueComment.all_objects.filter(pk=comment.pk).update(deleted_at=timezone.now() - OLD)
        purge.run()
        connection.check_constraints()
        row.refresh_from_db()
        assert row.issue_id == issue.pk and row.issue_comment_id is None
        assert not IssueComment.all_objects.filter(pk=comment.pk).exists()

    def test_lo_borrado_hace_poco_no_se_toca(self, project, create_user):
        issue = make_issue(project, "Reciente")
        w = log(issue, create_user)
        Issue.all_objects.filter(pk=issue.pk).update(deleted_at=timezone.now() - dt.timedelta(days=10))
        purge.run()
        w.refresh_from_db()
        assert w.issue_id == issue.pk and Issue.all_objects.filter(pk=issue.pk).exists()
        assert IssueActivity.objects.filter(issue_id=issue.pk).count() == 1

    def test_hija_viva_de_una_madre_vencida_queda_sin_madre(self, session_client, workspace, project):
        """Borrar en grupo no borra las hijas: sin esto, la purga de la madre se las lleva."""
        madre = make_issue(project, "Madre")
        hija = make_issue(project, "Hija", parent=madre)
        delete_bulk(session_client, workspace, project, [madre])
        expire(madre)
        purge.run()
        hija.refresh_from_db()
        assert hija.parent_id is None and hija.deleted_at is None

    def test_hija_borrada_con_horas_se_va_con_la_madre_y_deja_sus_horas(self, project, create_user):
        madre = make_issue(project, "Madre")
        hija = make_issue(project, "Hija", parent=madre)
        w = log(hija, create_user, 15)
        expire(madre)
        Issue.all_objects.filter(pk=hija.pk).update(deleted_at=timezone.now())
        purge.run()
        connection.check_constraints()
        w.refresh_from_db()
        assert w.issue_id is None and w.task_name == "Hija" and w.task_sequence == hija.sequence_id

    def test_si_se_fuera_a_llevar_algo_vivo_deshace_todo(self, project):
        """Una tarea viva en un estado vencido se borraría en cadena con el estado: no se elimina nada y queda el error."""
        state = State.objects.create(name="Vieja", group="unstarted", project=project, workspace=project.workspace)
        viva, vieja = make_issue(project, "Viva", state=state), make_issue(project, "Vieja")
        expire(vieja)
        State.all_objects.filter(pk=state.pk).update(deleted_at=timezone.now() - OLD)
        with pytest.raises(purge.PurgeAborted, match="Issue"):
            purge.run()
        assert Issue.all_objects.filter(pk__in=[viva.pk, vieja.pk]).count() == 2
        assert State.all_objects.filter(pk=state.pk).exists()

    def test_tarea_ya_borrada_en_un_estado_vencido_deja_sus_horas(self, project, create_user):
        state = State.objects.create(name="Vieja", group="unstarted", project=project, workspace=project.workspace)
        issue = make_issue(project, "Reciente", state=state)
        w = log(issue, create_user, 20)
        Issue.all_objects.filter(pk=issue.pk).update(deleted_at=timezone.now())
        State.all_objects.filter(pk=state.pk).update(deleted_at=timezone.now() - OLD)
        purge.run()
        w.refresh_from_db()
        assert w.issue_id is None and w.task_name == "Reciente"

    def test_pagina_vencida_se_elimina(self, project, create_user):
        page = Page.objects.create(name="Vieja", workspace=project.workspace, owned_by=create_user)
        Page.all_objects.filter(pk=page.pk).update(deleted_at=timezone.now() - OLD)
        purge.run()
        assert not Page.all_objects.filter(pk=page.pk).exists()


@pytest.mark.contract
class TestContratosConPlane:
    @pytest.mark.django_db
    def test_sin_la_preparacion_la_base_no_deja_perder_horas(self, project, create_user):
        """Si alguien corre la purga de Plane sola, tiene que fallar: nunca eliminar las horas en silencio."""
        issue = make_issue(project, "Vieja")
        IssueActivity.objects.filter(issue=issue).delete(soft=False)
        w = log(issue, create_user)
        expire(issue)
        with pytest.raises(IntegrityError), transaction.atomic():
            hard_delete()
            connection.check_constraints()
        assert Worklog.objects.filter(pk=w.pk).exists()

    def test_el_horario_de_plane_usa_nuestra_purga(self):
        """apps.py cambia la tarea de esa entrada: si Plane le cambia el nombre, la purga correría sin preparar."""
        from plane.celery import app

        nightly = [e["task"] for e in app.conf.beat_schedule.values() if "hard_delete" in e["task"] or "purge" in e["task"]]
        assert nightly == ["plane_mawesi.tasks.purge_deleted"]

    def test_unicas_relaciones_sin_borrado_en_cadena(self):
        """purge.prepare resuelve a mano estas relaciones DO_NOTHING. Una nueva frenaría la purga: hay que sumarla ahí."""
        from django.apps import apps
        from django.db import models

        found = {
            f"{f.model._meta.label}.{f.name}" for m in apps.get_models() for f in m._meta.local_fields
            if getattr(f, "remote_field", None) and f.remote_field.on_delete is models.DO_NOTHING
        }
        assert found == {"db.IssueActivity.issue", "db.IssueActivity.issue_comment", "mawesi.Worklog.issue"}


@pytest.mark.django_db
def test_migracion_devuelve_las_horas_borradas_con_su_tarea(project, create_user):
    from importlib import import_module

    borrada, viva = make_issue(project, "Borrada"), make_issue(project, "Viva")
    con_tarea, sin_motivo = log(borrada, create_user), log(viva, create_user)
    Worklog.all_objects.update(deleted_at=timezone.now())
    expire(borrada)
    with connection.cursor() as c:
        c.execute(import_module("plane_mawesi.migrations.0013_horas_de_tareas_borradas").RESTORE)
    assert list(Worklog.objects.values_list("pk", flat=True)) == [con_tarea.pk]
    assert Worklog.all_objects.get(pk=sin_motivo.pk).deleted_at is not None
