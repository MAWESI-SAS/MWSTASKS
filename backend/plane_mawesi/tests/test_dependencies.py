# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
import datetime as dt
from unittest import mock

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from plane.db.models import Issue, IssueActivity, IssueRelation, Project, ProjectMember, State

from plane_mawesi import dependencies as D
from plane_mawesi.models import DependencyPolicy
from plane_mawesi.tests.conftest import ADMIN, GUEST, MEMBER, make_user


@pytest.fixture
def states(db, project):
    ws = project.workspace
    mk = lambda name, group, seq: State.objects.create(name=name, group=group, project=project, workspace=ws, sequence=seq)
    return {
        "backlog": State.objects.get(project=project, group="backlog"),
        "todo": mk("Todo", "unstarted", 2), "doing": mk("In Progress", "started", 3), "blocked": mk("Blocked", "started", 4),
        "done": mk("Done", "completed", 5), "cancelled": mk("Cancelled", "cancelled", 6),
    }


def task(project, name, state, start=None, due=None):
    return Issue.objects.create(name=name, project=project, workspace=project.workspace, state=state,
                                start_date=start, target_date=due)


def depends(dependent, predecessor, kind=D.FS):
    """`dependent` espera a `predecessor` (guardado como lo guarda Plane)."""
    a, b = (dependent, predecessor) if kind == D.FS else (predecessor, dependent)
    return IssueRelation.objects.create(issue=a, related_issue=b, relation_type=kind, project=a.project, workspace=a.workspace)


def url(ws, project, tail):
    return f"/api/workspaces/{ws.slug}/projects/{project.id}/{tail}"


@pytest.mark.django_db
class TestReglas:
    def test_tipos_fs_ss_ff(self, project, states):
        a = task(project, "A", states["todo"])
        b = task(project, "B", states["todo"])
        depends(b, a, D.FS)
        assert [x["key"] for x in D.blockers(b, "started")] == [f"CON-{a.sequence_id}"]
        a.state = states["cancelled"]; a.save()
        assert D.blockers(b, "started") == []  # cancelada cuenta como resuelta

        c, d = task(project, "C", states["todo"]), task(project, "D", states["todo"])
        depends(d, c, D.SS)
        assert len(D.blockers(d, "started")) == 1
        c.state = states["doing"]; c.save()
        assert D.blockers(d, "started") == []

        e, f = task(project, "E", states["doing"]), task(project, "F", states["doing"])
        depends(f, e, D.FF)
        assert D.blockers(f, "started") == [] and len(D.blockers(f, "completed")) == 1

    def test_ciclos(self, project, states, workspace):
        a, b, c = (task(project, n, states["todo"]) for n in "ABC")
        depends(b, a)
        depends(c, b, D.SS)
        waits_for_a = D.reach(D.graph(workspace.id), a.id)
        assert waits_for_a == {str(a.id), str(b.id), str(c.id)}  # a no puede esperar a ninguna de las tres
        assert D.reach(D.graph(workspace.id), c.id) == {str(c.id)}
        assert D.reach(D.graph(workspace.id, reverse=True), c.id) == waits_for_a  # lo que c espera

    def test_corrimiento_flexible_mira_todos_los_predecesores(self, project, states):
        d = dt.date
        a = task(project, "A", states["doing"], d(2026, 11, 2), d(2026, 11, 6))
        b = task(project, "B", states["doing"], d(2026, 11, 2), d(2026, 11, 10))
        c = task(project, "C", states["todo"], d(2026, 11, 5), d(2026, 11, 9))
        depends(c, a)
        depends(c, b)
        # B termina el 10: C (5 al 9) tiene que empezar el 10 → se corre 5 días y conserva su duración.
        assert D.shift_needed(c, [(a, D.FS), (b, D.FS)]) == 5
        assert D.reschedule(b.id, None) == 1
        c.refresh_from_db()
        assert (c.start_date, c.target_date) == (d(2026, 11, 10), d(2026, 11, 14))
        # Ya no choca: no se mueve más, y nunca se adelanta.
        assert D.reschedule(b.id, None) == 0
        Issue.objects.filter(pk=b.pk).update(target_date=d(2026, 11, 3))
        assert D.reschedule(b.id, None) == 0

    def test_corrimiento_apagado(self, project, states):
        DependencyPolicy.objects.create(project=project, workspace=project.workspace, reschedule=False)
        a = task(project, "A", states["doing"], None, dt.date(2026, 11, 20))
        b = task(project, "B", states["todo"], dt.date(2026, 11, 1), dt.date(2026, 11, 2))
        depends(b, a)
        assert D.reschedule(a.id, None) == 0

    def test_desbloqueo_saca_de_blocked(self, project, states, create_user):
        a = task(project, "A", states["doing"])
        b = task(project, "B", states["blocked"])
        c = task(project, "C", states["doing"])
        depends(b, a)
        depends(b, c)
        a.state = states["done"]; a.save()
        assert D.unblock(a.id, create_user.id) == 0  # todavía espera a C
        c.state = states["done"]; c.save()
        assert D.unblock(c.id, create_user.id) == 1
        b.refresh_from_db()
        assert b.state_id == states["todo"].id
        assert IssueActivity.objects.filter(issue=b, field=D.FIELD, verb="unblocked").count() == 1

    def test_desbloqueo_sin_columna_por_hacer_vuelve_al_backlog(self, project, states, create_user):
        State.objects.filter(pk=states["todo"].pk).delete()
        a = task(project, "A", states["done"])
        b = task(project, "B", states["blocked"])
        depends(b, a)
        assert D.unblock(a.id, create_user.id) == 1
        b.refresh_from_db()
        assert b.state_id == states["backlog"].id


@pytest.mark.django_db
class TestApi:
    def test_no_deja_empezar_ni_terminar_bloqueada(self, member_factory, workspace, project, states):
        _, c = member_factory("ana@example.com", MEMBER)
        a = task(project, "Diseño", states["doing"])
        b = task(project, "Desarrollo", states["todo"])
        depends(b, a)
        r = c.patch(url(workspace, project, f"issues/{b.id}/"), {"state_id": str(states["doing"].id)}, format="json")
        assert r.status_code == 409 and r.json()["mawesi"] == "dependency_blocked" and "Diseño" in r.json()["error"]
        b.refresh_from_db()
        assert b.state_id == states["todo"].id
        # Volver atrás o cancelar sí se puede; otros campos también.
        assert c.patch(url(workspace, project, f"issues/{b.id}/"), {"state_id": str(states["backlog"].id)}, format="json").status_code in (200, 204)
        assert c.patch(url(workspace, project, f"issues/{b.id}/"), {"priority": "high"}, format="json").status_code in (200, 204)
        # Con la política apagada pasa.
        DependencyPolicy.objects.create(project=project, workspace=workspace, enforce=False)
        assert c.patch(url(workspace, project, f"issues/{b.id}/"), {"state_id": str(states["doing"].id)}, format="json").status_code in (200, 204)

    def test_put_no_existe(self, member_factory, workspace, project, states):
        """La tarea se cambia con PATCH, como en Plane: PUT responde 405 y no cambia nada."""
        _, c = member_factory("ana@example.com", MEMBER)
        t = task(project, "Diseño", states["todo"])
        r = c.put(url(workspace, project, f"issues/{t.id}/"), {"name": "Cambiado"}, format="json")
        assert r.status_code == 405, r.content
        t.refresh_from_db()
        assert t.name == "Diseño"

    def test_api_key(self, api_key_client, workspace, project, states, member_factory):
        a = task(project, "A", states["doing"])
        b = task(project, "B", states["todo"])
        depends(b, a)
        # El dueño del token es admin del workspace (fixture de Plane): integración, no se frena.
        r = api_key_client.patch(f"/api/v1/workspaces/{workspace.slug}/projects/{project.id}/work-items/{b.id}/",
                                 {"state": str(states["doing"].id)}, format="json")
        assert r.status_code == 200

    def test_api_key_de_miembro_se_frena(self, workspace, project, states, member_factory):
        from rest_framework.test import APIClient

        from plane.db.models import APIToken

        u, _ = member_factory("empleado.ai@example.com", MEMBER)
        token = APIToken.objects.create(user=u, workspace=workspace, label="MAWESI AI", user_type=0)
        cli = APIClient()
        cli.credentials(HTTP_X_API_KEY=token.token)
        a = task(project, "A", states["doing"])
        b = task(project, "B", states["todo"])
        depends(b, a)
        r = cli.patch(f"/api/v1/workspaces/{workspace.slug}/projects/{project.id}/issues/{b.id}/",
                      {"state": str(states["done"].id)}, format="json")
        assert r.status_code == 409

    def test_relacion_que_cierra_un_circulo(self, member_factory, workspace, project, states):
        _, c = member_factory("ana@example.com", ADMIN)
        a = task(project, "A", states["todo"])
        b = task(project, "B", states["todo"])
        depends(b, a)
        r = c.post(url(workspace, project, f"issues/{b.id}/issue-relation/"), {"relation_type": "blocking", "issues": [str(a.id)]}, format="json")
        assert r.status_code == 400 and r.json()["mawesi"] == "dependency_cycle"
        r = c.post(url(workspace, project, f"issues/{a.id}/issue-relation/"), {"relation_type": "relates_to", "issues": [str(b.id)]}, format="json")
        assert r.status_code == 201

    def test_estado_para_las_tarjetas(self, member_factory, workspace, project, states):
        _, c = member_factory("ana@example.com", MEMBER)
        a = task(project, "A", states["doing"], dt.date(2026, 11, 2), dt.date(2026, 11, 9))
        b = task(project, "B", states["todo"], dt.date(2026, 11, 5), dt.date(2026, 11, 6))
        libre = task(project, "Libre", states["todo"])
        depends(b, a)
        data = c.get(f"/api/mawesi/workspaces/{workspace.slug}/projects/{project.id}/dependencies/?issue_ids={a.id},{b.id},{libre.id}").json()
        assert list(data) == [str(b.id)]
        assert data[str(b.id)]["conflict"] and data[str(b.id)]["blocked_by"][0]["name"] == "A"

    def test_lote_de_dependencias_desde_clickup(self, api_key_client, workspace, project, states):
        a = task(project, "053", states["todo"])
        b = task(project, "055", states["todo"])
        Issue.objects.filter(pk=a.pk).update(external_source="clickup", external_id="053")
        Issue.objects.filter(pk=b.pk).update(external_source="clickup", external_id="055")
        IssueRelation.objects.create(issue=a, related_issue=b, relation_type="relates_to", project=project, workspace=workspace)
        r = api_key_client.post(f"/api/v1/mawesi/workspaces/{workspace.slug}/relations/",
                                {"external_source": "clickup", "relation_type": "blocked_by", "pairs": [["055", "053"]]},
                                format="json").json()
        assert r["convertidas"] == 1 and r["creadas"] == 0
        rel = IssueRelation.objects.get()
        assert (rel.issue_id, rel.related_issue_id, rel.relation_type) == (b.id, a.id, "blocked_by")  # 055 espera a 053


@pytest.mark.django_db
class TestAlCrearLaDependencia:
    """Plane crea la relación y escribe el historial en su tarea `issue_activity`: acá corre de verdad."""

    D1, D5, D9, D12 = (dt.date(2026, 11, n) for n in (2, 5, 9, 12))

    @pytest.fixture
    def create(self, member_factory, workspace, project, django_capture_on_commit_callbacks):
        user, client = member_factory("ana@example.com", MEMBER)

        def run(issue, rtype, *others):
            pending = []

            def later(self, args=None, kwargs=None, **options):
                pending.append((self, args or (), kwargs or {}))

            with mock.patch("celery.app.task.Task.apply_async", later), django_capture_on_commit_callbacks(execute=True):
                r = client.post(url(workspace, project, f"issues/{issue.id}/issue-relation/"),
                                {"relation_type": rtype, "issues": [str(o.id) for o in others]}, format="json")
            for _ in range(20):  # como el worker: cada tarea puede encolar otras
                if not pending:
                    break
                job, args, kwargs = pending.pop(0)
                if job.name.endswith(("issue_activity", "run_dependencies")):
                    with mock.patch("celery.app.task.Task.apply_async", later), django_capture_on_commit_callbacks(execute=True):
                        job.apply(args=args, kwargs=kwargs)
            return r
        run.user = user
        return run

    def dates(self, issue):
        issue.refresh_from_db()
        return issue.start_date, issue.target_date

    @pytest.mark.parametrize("from_dependent", [True, False])
    def test_corre_solo_la_dependiente_nueva(self, create, project, states, from_dependent):
        a = task(project, "A", states["doing"], self.D1, self.D9)
        nueva = task(project, "Nueva", states["todo"], self.D5, self.D9)
        vieja = task(project, "Vieja", states["todo"], self.D5, self.D9)
        depends(vieja, a)  # ya chocaba (copiada de ClickUp): no se toca
        r = create(nueva, "blocked_by", a) if from_dependent else create(a, "blocking", nueva)
        assert r.status_code == 201
        assert self.dates(nueva) == (self.D9, dt.date(2026, 11, 13))
        assert self.dates(vieja) == (self.D5, self.D9)
        assert self.dates(a) == (self.D1, self.D9)

    def test_la_cadena_de_la_que_se_corrio_sigue_sola(self, create, project, states):
        """Como al cambiar la fecha a mano: lo que espera a la tarea que se corrió se corre también si choca."""
        a = task(project, "A", states["doing"], self.D1, self.D12)
        b = task(project, "B", states["todo"], self.D5, self.D9)
        c = task(project, "C", states["todo"], self.D9, self.D9)
        depends(c, b)
        create(b, "blocked_by", a)
        assert self.dates(b) == (self.D12, dt.date(2026, 11, 16))
        assert self.dates(c) == (dt.date(2026, 11, 16), dt.date(2026, 11, 16))

    def test_si_la_nueva_no_choca_no_mueve_nada(self, create, project, states):
        a = task(project, "A", states["doing"], self.D1, self.D9)
        libre = task(project, "Libre", states["doing"], self.D1, self.D1)
        b = task(project, "B", states["todo"], self.D5, self.D9)
        depends(b, a)  # choca desde antes
        create(b, "blocked_by", libre)
        assert self.dates(b) == (self.D5, self.D9)

    def test_entre_proyectos_hace_falta_ser_miembro_de_los_dos(self, create, workspace, project, states, create_user):
        otro = Project.objects.create(name="Otro", identifier="OTR", workspace=workspace, created_by=create_user)
        estado = State.objects.create(name="Todo", group="unstarted", project=otro, workspace=workspace)
        mia, ajena = task(project, "Mía", states["todo"]), task(otro, "Ajena", estado)
        r = create(mia, "blocking", ajena)
        assert r.status_code == 403 and r.json()["mawesi"] == "dependency_forbidden" and "Ajena" not in str(r.json())
        assert not IssueRelation.objects.exists()
        ProjectMember.objects.create(project=otro, workspace=workspace, member=create.user, role=MEMBER)
        assert create(mia, "blocking", ajena).status_code == 201

    def test_ids_mal_escritos(self, create, workspace, project, states, member_factory):
        _, c = member_factory("beto@example.com", MEMBER)
        a = task(project, "A", states["todo"])
        r = c.post(url(workspace, project, f"issues/{a.id}/issue-relation/"), {"relation_type": "blocking", "issues": ["x"]}, format="json")
        assert r.status_code == 400


@pytest.mark.django_db
class TestPermisoYDependencia:
    def test_sin_permiso_responde_403(self, member_factory, workspace, project, states):
        a, b = task(project, "Primera", states["todo"]), task(project, "B", states["todo"])
        depends(b, a)
        body = {"state_id": str(states["doing"].id)}
        afuera = APIClient()
        afuera.force_authenticate(user=make_user("afuera@example.com"))
        _, invitado = member_factory("invitado@example.com", GUEST)
        for client in (afuera, invitado):
            r = client.patch(url(workspace, project, f"issues/{b.id}/"), body, format="json")
            assert r.status_code == 403 and "Primera" not in r.content.decode()

    def test_un_invitado_no_crea_dependencias(self, member_factory, workspace, project, states):
        """Plane lo rechaza: por eso nuestro control no contesta por él."""
        _, c = member_factory("invitado@example.com", GUEST)
        a, b = task(project, "A", states["todo"]), task(project, "B", states["todo"])
        depends(b, a)
        r = c.post(url(workspace, project, f"issues/{a.id}/issue-relation/"), {"relation_type": "blocked_by", "issues": [str(b.id)]}, format="json")
        assert r.status_code == 403 and IssueRelation.objects.count() == 1

    def test_el_invitado_que_la_creo_tambien_se_frena(self, member_factory, workspace, project, states):
        invitado, c = member_factory("invitado@example.com", GUEST)
        a, b = task(project, "A", states["todo"]), task(project, "B", states["todo"])
        Issue.objects.filter(pk=b.pk).update(created_by=invitado)
        depends(b, a)
        assert c.patch(url(workspace, project, f"issues/{b.id}/"), {"state_id": str(states["doing"].id)}, format="json").status_code == 409


@pytest.mark.django_db
def test_estado_de_muchas_tareas_con_las_mismas_consultas(member_factory, workspace, project, states):
    _, c = member_factory("ana@example.com", MEMBER)
    a = task(project, "A", states["doing"])
    waiting = [task(project, f"T{n}", states["todo"]) for n in range(12)]
    for t in waiting:
        depends(t, a)

    def ask(tasks):
        path = f"/api/mawesi/workspaces/{workspace.slug}/projects/{project.id}/dependencies/?issue_ids={','.join(str(t.id) for t in tasks)}"
        with CaptureQueriesContext(connection) as ctx:
            assert len(c.get(path).json()) == len(tasks)
        return len(ctx)

    assert ask(waiting[:2]) == ask(waiting)


def test_mensaje_corta_nombres_largos():
    largo = {"key": "CM-1", "name": "[US-56-BE-2] Proyección y veredicto de la revisión técnico-mecánica (RTM)", "kind": D.FS, "state": "Todo"}
    msg = D.message([largo])
    assert msg.startswith("Esta tarea está bloqueada: espera a CM-1 ([US-56-BE-2] Proyección") and "…)." in msg
