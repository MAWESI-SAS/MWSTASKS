# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Recorrido de una tarea (ver `plane_mawesi/trip.py`): sale del historial de Plane y de las horas registradas."""
import datetime as dt

from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response

from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.db.models import APIToken, Issue, IssueActivity, ProjectMember, State, User

from plane_mawesi import services
from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.models import Worklog
from plane_mawesi.trip import Event, by_issue, trip
from plane_mawesi.views.properties import FORBIDDEN, READ_ROLES
from plane_mawesi.views.sla import calendar_of, policy_of


def events_of(issues: list) -> dict:
    """{id: (eventos, estado con el que nació la tarea)} de cada tarea, con dos consultas en total."""
    ids = [i.id for i in issues]
    changes = by_issue(IssueActivity.objects.filter(issue_id__in=ids, field__in=("state", "assignees")).order_by("created_at")
                       .values_list("issue_id", "created_at", "field", "actor_id", "old_value", "new_value", "new_identifier"))
    hours = by_issue(Worklog.objects.filter(issue_id__in=ids).values_list("issue_id", "created_at", "member_id"))
    out = {}
    for issue in issues:
        events, first_state = [], None
        if issue.created_by_id:
            events.append(Event(issue.created_at, str(issue.created_by_id)))
        for at, field, actor, old, new, new_id in changes.get(issue.id, ()):
            if field == "state":
                first_state = first_state or old
                if actor:
                    events.append(Event(at, str(actor), new))
            elif new_id:  # sin `new_identifier` es alguien que dejó de ser responsable
                events.append(Event(at, str(new_id)))
        events += [Event(at, str(member)) for at, member in hours.get(issue.id, ())]
        out[issue.id] = events, first_state or (issue.state.name if issue.state else "")
    return out


def people_of(user_ids, agents) -> dict:
    users = User.objects.filter(pk__in=user_ids).select_related("avatar_asset")
    return {str(u.id): {"name": f"{u.first_name} {u.last_name}".strip() or u.display_name, "avatar_url": u.avatar_url,
                        "is_ai": str(u.id) in agents} for u in users}


class IssueTripEndpoint(PlaneSessionAPIView):
    """GET → {segments, people, agents: empleados AI del proyecto, day_minutes: minutos de un día hábil}."""

    def get(self, request, slug, project_id, issue_id):
        if services.project_role(request.user, slug, project_id) not in READ_ROLES:
            return FORBIDDEN()
        issue = (Issue.issue_objects.filter(workspace__slug=slug, project_id=project_id, pk=issue_id)
                 .select_related("state").first())
        if issue is None:
            return Response({"error": "No existe."}, status=status.HTTP_404_NOT_FOUND)
        cal = calendar_of(policy_of(slug, project_id))
        events, first_state = events_of([issue])[issue.id]
        done = issue.state and issue.state.group == "completed" and issue.completed_at
        segments = trip(events, first_state=first_state, end=issue.completed_at if done else timezone.now(), cal=cal)
        ids = {s["user_id"] for s in segments}
        # Con token apagado también: un empleado AI que ya no trabaja sigue siendo un empleado AI en el historial.
        agents = {str(i) for i in APIToken.objects.filter(label=TOKEN_LABEL, workspace__slug=slug)
                  .values_list("user_id", flat=True)}
        members = ProjectMember.objects.filter(project_id=project_id, is_active=True, member_id__in=agents)
        groups = dict(State.objects.filter(project_id=project_id).values_list("name", "group"))
        return Response({
            "segments": [{**s, "group": groups.get(s["state"], "")} for s in segments],
            "people": people_of(ids, agents),
            "agents": [str(i) for i in members.values_list("member_id", flat=True)],
            "day_minutes": int((dt.datetime.combine(dt.date.min, cal.end) - dt.datetime.combine(dt.date.min, cal.start))
                               .total_seconds() // 60),
        })
