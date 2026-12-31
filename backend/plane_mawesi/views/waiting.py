# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Pantalla "Te toca" (ver `plane_mawesi/waiting.py`)."""
from rest_framework.response import Response

from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.db.models import Issue, IssueAssignee, IssueComment

from plane_mawesi import services
from plane_mawesi import waiting as W
from plane_mawesi.views.properties import FORBIDDEN
from plane_mawesi.views.trip import people_of

MAX_ITEMS = 300


class WaitingEndpoint(PlaneSessionAPIView):
    """GET → {counts, items, people}; `?only=counts` → {counts}, para el número del menú. Solo de los proyectos donde quien
    llama es miembro. No manda el texto de los comentarios: la pantalla pide el que se está leyendo."""

    def get(self, request, slug):
        if not services.works_in(request.user, slug):
            return FORBIDDEN()
        agents = W.agents_of(slug)
        found = W.waiting(request.user, services.readable_projects(request.user, slug), agents)
        counts = W.counts(found)
        if request.GET.get("only") == "counts":
            return Response({"counts": counts})

        found = found[:MAX_ITEMS]
        ids = {i.issue_id for i in found}
        issues = {i.id: i for i in Issue.issue_objects.filter(pk__in=ids).select_related("project", "state").only(
            "id", "name", "sequence_id", "target_date", "project__id", "project__name", "project__identifier", "state__id", "state__name")}
        comments = {pk: (actor, at) for pk, actor, at in IssueComment.objects.filter(
            pk__in={i.comment_id for i in found if i.comment_id}).values_list("id", "actor_id", "created_at")}
        assignees = {}
        for issue_id, who in IssueAssignee.objects.filter(issue_id__in=ids).order_by("created_at").values_list("issue_id", "assignee_id"):
            assignees.setdefault(issue_id, []).append(str(who))
        targets = W.targets({i.project_id for i in issues.values()})

        items = []
        for item in found:
            issue = issues.get(item.issue_id)
            if issue is None:  # la borraron entre una consulta y la otra
                continue
            who, at = comments.get(item.comment_id, (None, None))
            items.append({
                "group": item.group, "old": item.old, "id": str(issue.id), "name": issue.name,
                "key": f"{issue.project.identifier}-{issue.sequence_id}",
                "project_id": str(issue.project_id), "project": issue.project.name,
                "state_id": str(issue.state_id) if issue.state_id else None, "state": issue.state.name if issue.state else "",
                "target_date": issue.target_date, "assignee_ids": assignees.get(issue.id, []),
                "comment": {"id": str(item.comment_id), "actor": str(who) if who else None, "created_at": at} if at else None,
                **targets.get(issue.project_id, {"approve": None, "send_back": None}),
            })
        people = {i["comment"]["actor"] for i in items if i["comment"] and i["comment"]["actor"]}
        return Response({"counts": counts, "items": items,
                         "people": people_of(people | {str(request.user.id)}, {str(a) for a in agents})})
