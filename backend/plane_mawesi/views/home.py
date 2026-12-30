# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Inicio del diseño nuevo (ver `plane_mawesi/home.py`): las tareas que se movieron y las que la persona tiene asignadas."""
from django.db.models import Case, F, IntegerField, Value, When
from django.utils import timezone
from rest_framework.response import Response

from plane.app.permissions import ROLE
from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.db.models import APIToken, Issue, IssueActivity, ProjectMember, WorkspaceMember

from plane_mawesi import home as H
from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.models import Worklog
from plane_mawesi.recurrence import today as _today
from plane_mawesi.sla import Calendar
from plane_mawesi.views.properties import FORBIDDEN, READ_ROLES
from plane_mawesi.views.trip import events_of, people_of

MINE = 6
CLOSED = ("completed", "cancelled")
PRIORITY = {"urgent": 0, "high": 1, "medium": 2, "low": 3}
GROUP = {"started": 0, "unstarted": 1}
_order = lambda field, ranks: Case(*[When(**{field: k}, then=Value(v)) for k, v in ranks.items()], default=Value(9),
                                   output_field=IntegerField())


def _movements(projects, since):
    """(tarea, cuándo, quién) de todo lo que cuenta como mover una tarea: ver trip.py."""
    rows = IssueActivity.objects.filter(project_id__in=projects, created_at__gte=since, field__in=("state", "assignees"))
    for issue_id, at, field, actor, new_id in rows.values_list("issue_id", "created_at", "field", "actor_id", "new_identifier"):
        who = actor if field == "state" else new_id
        if issue_id and who:
            yield issue_id, at, who
    yield from (Issue.issue_objects.filter(project_id__in=projects, created_at__gte=since, created_by__isnull=False)
                .values_list("id", "created_at", "created_by_id"))
    yield from Worklog.objects.filter(project_id__in=projects, created_at__gte=since).values_list("issue_id", "created_at", "member_id")


def _brief(issue):
    return {"id": str(issue.id), "key": f"{issue.project.identifier}-{issue.sequence_id}", "name": issue.name,
            "group": issue.state.group if issue.state else ""}


class HomeEndpoint(PlaneSessionAPIView):
    """GET → {days, moved, finished, tasks, people, mine, mine_total}. Solo de los proyectos donde quien llama es miembro."""

    def get(self, request, slug):
        if not WorkspaceMember.objects.filter(member=request.user, workspace__slug=slug, is_active=True,
                                              role__in=(ROLE.ADMIN.value, ROLE.MEMBER.value)).exists():
            return FORBIDDEN()
        me = str(request.user.id)
        projects = list(ProjectMember.objects.filter(
            member=request.user, workspace__slug=slug, is_active=True, role__in=READ_ROLES,
            project__archived_at__isnull=True, project__deleted_at__isnull=True).values_list("project_id", flat=True))
        cal = Calendar()
        days = H.last_days(_today(), cal)
        since = H.start_of(days, cal)

        moved = H.moved(_movements(projects, since))
        # Sin las borradas, archivadas ni borradores, que también dejan historial.
        groups = dict(Issue.issue_objects.filter(pk__in=moved, project_id__in=projects).values_list("id", "state__group"))
        moved = {k: v for k, v in moved.items() if k in groups}
        picked = H.pick(moved, me, {k for k, g in groups.items() if g not in CLOSED})
        issues = {i.id: i for i in Issue.issue_objects.filter(pk__in=picked).select_related("project", "state")}
        history = events_of(list(issues.values()))
        tasks = []
        for issue_id in picked:
            issue = issues[issue_id]
            events, _ = history[issue_id]
            end = None
            if issue.state and issue.state.group in CLOSED:
                end = (issue.state.group == "completed" and issue.completed_at) or moved[issue_id].last
            tasks.append({**_brief(issue), "path": H.path(events, days, cal, end)})

        agents = {str(i) for i in APIToken.objects.filter(label=TOKEN_LABEL, workspace__slug=slug).values_list("user_id", flat=True)}
        mine = (Issue.issue_objects.filter(project_id__in=projects, issue_assignee__assignee=request.user,
                                           issue_assignee__deleted_at__isnull=True).exclude(state__group__in=CLOSED))
        first = (mine.select_related("project", "state")
                 .order_by(_order("priority", PRIORITY), _order("state__group", GROUP), F("target_date").asc(nulls_last=True), "-updated_at"))
        return Response({
            "days": days,
            "moved": len(moved),
            "finished": Issue.issue_objects.filter(project_id__in=projects, state__group="completed", completed_at__gte=since).count(),
            "tasks": tasks,
            "people": people_of({me} | {u for t in tasks for u in t["path"] if u}, agents),
            "mine": [{**_brief(i), "project": i.project.name, "state": i.state.name if i.state else "", "priority": i.priority,
                      "target_date": i.target_date} for i in first[:MINE]],
            "mine_total": mine.count(),
        })
