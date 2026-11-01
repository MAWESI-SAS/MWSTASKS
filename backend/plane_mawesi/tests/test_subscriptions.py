# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Solo sigue una tarea (y le llegan sus correos) quien tiene que ver con ella. Ver subscriptions.py."""
import io
import json

import pytest
from django.core.management import call_command

from plane.db.models import Issue, IssueAssignee, IssueComment, IssueMention, IssueSubscriber, UserNotificationPreference

from plane_mawesi.tests.conftest import MEMBER


def auto(issue, user):
    """Como el proceso de avisos de Plane: get_or_create sin pedido (sin autor)."""
    return IssueSubscriber.objects.get_or_create(project_id=issue.project_id, issue_id=issue.id, subscriber_id=user.id)


def sigue(issue, user):
    return IssueSubscriber.objects.filter(issue=issue, subscriber=user).exists()


@pytest.mark.django_db
class TestReglaEnElMomento:
    def test_tocar_algo_no_suscribe(self, issue, member_factory):
        ana, _ = member_factory("ana@example.com", MEMBER)
        auto(issue, ana)
        assert not sigue(issue, ana)
        auto(issue, ana)  # la próxima acción tampoco deja filas borradas acumuladas
        assert IssueSubscriber.all_objects.filter(issue=issue, subscriber=ana).count() == 0

    def test_responsable_creador_mencionado_y_quien_comenta_si(self, project, member_factory):
        ws = project.workspace
        res, _ = member_factory("res@example.com", MEMBER)
        cre, _ = member_factory("cre@example.com", MEMBER)
        men, _ = member_factory("men@example.com", MEMBER)
        com, _ = member_factory("com@example.com", MEMBER)
        i = Issue.objects.create(name="T", project=project, workspace=ws)
        Issue.objects.filter(pk=i.pk).update(created_by=cre)
        IssueAssignee.objects.create(issue=i, assignee=res, project=project, workspace=ws)
        IssueMention.objects.create(issue=i, mention=men, project=project, workspace=ws)
        IssueComment.objects.create(issue=i, actor=com, comment_html="<p>¿Y esto?</p>", project=project, workspace=ws)
        for u in (res, cre, men, com):
            auto(i, u)
            assert sigue(i, u), u.email

    def test_los_comentarios_copiados_de_clickup_no_cuentan(self, issue, member_factory):
        mau, _ = member_factory("mau@example.com", MEMBER)
        IssueComment.objects.create(issue=issue, actor=mau, comment_html="<p>de ClickUp</p>", project=issue.project,
                                    workspace=issue.workspace, external_source="clickup", external_id="c1")
        auto(issue, mau)
        assert not sigue(issue, mau)

    def test_suscribirme_a_mano_se_respeta(self, issue, member_factory):
        ana, c = member_factory("ana@example.com", MEMBER)
        r = c.post(f"/api/workspaces/{issue.workspace.slug}/projects/{issue.project_id}/issues/{issue.id}/subscribe/")
        assert r.status_code in (200, 201), r.content
        assert sigue(issue, ana)  # el botón de Plane la guarda con el usuario como autor: la regla no la toca


@pytest.mark.django_db
class TestLimpiezaUnaVez:
    def test_cuenta_sin_tocar_y_con_apply_saca_con_borrado_suave(self, issue, member_factory):
        ana, _ = member_factory("ana@example.com", MEMBER)
        res, _ = member_factory("res@example.com", MEMBER)
        IssueAssignee.objects.create(issue=issue, assignee=res, project=issue.project, workspace=issue.workspace)
        # Filas viejas (antes de la regla): se crean sin pasar por la señal.
        IssueSubscriber.objects.bulk_create([
            IssueSubscriber(project_id=issue.project_id, workspace_id=issue.workspace_id, issue=issue, subscriber=u)
            for u in (ana, res)])
        err = io.StringIO()
        call_command("mawesi_prune_subscriptions", "--workspace", issue.workspace.slug, stderr=err)
        assert ": 1" in err.getvalue() and sigue(issue, ana)
        out = io.StringIO()
        call_command("mawesi_prune_subscriptions", "--workspace", issue.workspace.slug, "--apply", stdout=out, stderr=err)
        assert [r["subscriber"] for r in json.loads(out.getvalue())] == [str(ana.id)]
        assert not sigue(issue, ana) and sigue(issue, res)
        assert IssueSubscriber.all_objects.get(issue=issue, subscriber=ana).deleted_at is not None


@pytest.mark.django_db
def test_empleado_ai_sin_correo(workspace, project):
    from plane_mawesi.agents import Agent, sync_agent

    sync_agent(workspace, Agent(email="lucia@mawesi.dev", name="Lucía", projects=["*"]))
    p = UserNotificationPreference.objects.get(user__email="lucia@mawesi.dev")
    assert not any([p.property_change, p.state_change, p.comment, p.mention, p.issue_completed])


@pytest.mark.contract
def test_contrato_plane_suscribe_al_que_actua_con_get_or_create():
    """La regla depende de que Plane suscriba a quien actúa con get_or_create (dispara la señal) y sin autor."""
    import inspect

    from plane.bgtasks import notification_task

    src = inspect.getsource(notification_task.notifications)
    assert "IssueSubscriber.objects.get_or_create(" in src and "subscriber_id=actor_id" in src
