# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""La franja de la tarea: los 4 estados, y cuándo no hay franja."""
import datetime as dt

import pytest
from django.utils import timezone

from plane.db.models import APIToken, Issue, IssueActivity, IssueAssignee, IssueComment, ProjectMember, State

from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.tests.conftest import GUEST, MEMBER, make_user

pytestmark = pytest.mark.django_db
NOW = timezone.now()


@pytest.fixture
def states(project, workspace):
    new = lambda name, group, n: State.objects.create(name=name, group=group, sequence=n, project=project, workspace=workspace)
    return {"todo": new("Todo", "unstarted", 500), "doing": new("In Progress", "started", 1000), "review": new("In Review", "started", 2000),
            "approved": new("Approved", "started", 3000), "blocked": new("Blocked", "started", 1500),
            "done": new("Done", "completed", 4000), "cancelled": new("Cancelled", "cancelled", 5000)}


@pytest.fixture
def bot(member_factory, workspace):
    user, _ = member_factory("backend.ai@x.co", MEMBER)
    APIToken.objects.create(user=user, workspace=workspace, label=TOKEN_LABEL)
    return user


@pytest.fixture
def world(issue, states, session_client):
    """Lo que pasa en la tarea, en orden: cada paso, una hora después del anterior."""
    class World:
        at = NOW - dt.timedelta(hours=100)

        def _tick(self):
            self.at += dt.timedelta(hours=1)
            return self.at

        def assign(self, user):
            IssueAssignee.objects.create(issue=issue, assignee=user, project=issue.project, workspace=issue.workspace)

        def move(self, user, key):
            old = Issue.objects.get(pk=issue.pk).state
            Issue.objects.filter(pk=issue.pk).update(state=states[key], completed_at=self.at if key == "done" else None)
            row = IssueActivity.objects.create(issue=issue, project=issue.project, workspace=issue.workspace, actor=user, verb="updated",
                                               field="state", old_value=old.name if old else "", new_value=states[key].name)
            IssueActivity.objects.filter(pk=row.pk).update(created_at=self._tick())

        def say(self, user, mentions=None):
            tag = f'<mention-component id="1" entity_identifier="{mentions.id}" entity_name="user_mention"></mention-component>' if mentions else ""
            row = IssueComment.objects.create(issue=issue, project=issue.project, workspace=issue.workspace, actor=user, comment_html=f"<p>{tag} Listo.</p>")
            IssueComment.objects.filter(pk=row.pk).update(created_at=self._tick())

        url = f"/api/mawesi/workspaces/{issue.workspace.slug}/projects/{issue.project_id}/issues/{issue.id}/agent/"

        def read(self):
            r = session_client.get(self.url)
            assert r.status_code == 200, r.content
            return r.json()

        def see(self):
            s = self.read()["status"]
            return s and (s["state"], s["asked"], s["returned"])
    return World()


def test_el_camino_completo(world, bot, create_user):
    world.assign(bot)
    assert world.see() == ("idle", False, False)
    world.move(bot, "doing")
    assert world.see() == ("working", False, False)
    world.say(bot, mentions=create_user)
    assert world.see() == ("waiting", True, False)
    world.say(create_user)
    assert world.see() == ("working", False, False)
    world.say(bot)
    world.move(bot, "review")
    d = world.read()
    assert (d["status"]["state"], d["status"]["asked"], d["status"]["people"]) == ("waiting", False, [])
    assert d["people"] == {str(bot.id): {"name": "backend.ai", "avatar_url": None, "is_ai": True}}
    world.move(create_user, "doing")
    assert world.see() == ("idle", False, True)  # devuelta: todavía no la retomó
    world.say(bot)
    assert world.see() == ("working", False, False)
    world.move(bot, "review")
    world.move(create_user, "approved")
    assert world.see() == ("delivered", False, False)
    world.move(create_user, "done")
    assert world.see() == ("delivered", False, False)


def test_a_quien_espera(world, bot, create_user, member_factory):
    ana, _ = member_factory("ana@x.co", MEMBER)
    world.assign(ana)
    world.assign(bot)
    world.move(bot, "review")
    world.say(bot, mentions=create_user)
    d = world.read()
    assert d["status"]["people"] == [str(ana.id), str(create_user.id)] and set(d["people"]) == {str(i.id) for i in (ana, bot, create_user)}
    ProjectMember.objects.filter(member=ana).update(is_active=False)  # ya no está: no puede contestar
    assert world.read()["status"]["people"] == [str(create_user.id)]


def test_la_franja_y_te_toca_dicen_lo_mismo(world, issue, bot, create_user, member_factory, session_client):
    """Una entrega sin responsable que nombra a una persona: le toca a ella, una sola vez y con el botón de aprobar."""
    _, ana_client = member_factory("ana@x.co", MEMBER)
    waiting = f"/api/mawesi/workspaces/{issue.workspace.slug}/waiting/"
    groups = lambda client: [i["group"] for i in client.get(waiting).json()["items"]]
    world.move(bot, "review")
    world.say(bot, mentions=create_user)
    assert world.read()["status"]["people"] == [str(create_user.id)]
    assert groups(session_client) == ["review"] and groups(ana_client) == ["free"]
    world.move(create_user, "approved")  # aprobar también contesta la mención
    assert world.see() == ("delivered", False, False) and groups(session_client) == []


def test_sin_franja(world, issue, bot, create_user, member_factory):
    ana, _ = member_factory("ana@x.co", MEMBER)
    assert world.see() is None  # ningún empleado AI
    world.say(ana)
    world.move(ana, "doing")
    assert world.see() is None
    world.assign(bot)
    for key in ("blocked", "cancelled", "done"):  # bloqueada, cancelada, o la terminó una persona
        world.move(ana, key)
        assert world.see() is None, key
    world.say(bot)
    world.move(bot, "review")
    world.say(ana)  # lo último lo dijo una persona
    assert world.see() is None


def test_la_tomo_una_persona(world, bot, create_user):
    world.say(bot)
    world.assign(create_user)
    world.move(create_user, "doing")
    assert world.see() is None


def test_permisos(world, issue, bot, member_factory):
    from rest_framework.test import APIClient
    _, guest = member_factory("invitado@x.co", GUEST)
    assert guest.get(world.url).status_code in (200, 403)
    out = APIClient()
    assert out.get(world.url).status_code == 401
    out.force_authenticate(user=make_user("fuera@x.co"))
    assert out.get(world.url).status_code == 403
    Issue.objects.filter(pk=issue.pk).update(deleted_at=timezone.now())
    member = member_factory("eva@x.co", MEMBER)[1]
    assert member.get(world.url).status_code == 404


def test_cuantas_consultas(world, bot, create_user, session_client, django_assert_max_num_queries):
    world.assign(bot)
    for _ in range(8):
        world.say(bot, mentions=create_user)
        world.say(create_user)
    with django_assert_max_num_queries(14):
        world.read()
