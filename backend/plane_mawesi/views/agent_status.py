# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""La franja de una tarea (ver `plane_mawesi/agent_status.py`) y los comentarios que mencionan de verdad (ver `mentions.py`)."""
from django.http import QueryDict
from rest_framework import status
from rest_framework.response import Response

from plane.api.views import IssueCommentListCreateAPIEndpoint
from plane.app.views import IssueCommentViewSet
from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.db.models import Issue, ProjectMember
from plane.utils.exception_logger import log_exception

from plane_mawesi import services
from plane_mawesi.agent_status import agent_status
from plane_mawesi.mentions import Member, link
from plane_mawesi.views.properties import FORBIDDEN, READ_ROLES
from plane_mawesi.views.trip import people_of
from plane_mawesi.waiting import agents_of


class IssueAgentEndpoint(PlaneSessionAPIView):
    """GET → {status: null o {state, agent, since, last_at, people, asked, returned}, people: {id: {name, avatar_url, is_ai}}}."""

    def get(self, request, slug, project_id, issue_id):
        if services.project_role(request.user, slug, project_id) not in READ_ROLES:
            return FORBIDDEN()
        issue = (Issue.issue_objects.filter(workspace__slug=slug, project_id=project_id, pk=issue_id)
                 .select_related("state").first())
        if issue is None:
            return Response({"error": "No existe."}, status=status.HTTP_404_NOT_FOUND)
        agents = agents_of(slug)
        found = agent_status(issue, agents) if agents else None
        if found is None:
            return Response({"status": None, "people": {}})
        return Response({
            "status": {"state": found.state, "agent": found.agent_id, "since": found.since, "last_at": found.last_at,
                       "people": found.people, "asked": found.asked, "returned": found.returned},
            "people": people_of({found.agent_id, *found.people}, {str(a) for a in agents}),
        })


def _link_mentions(request, slug, project_id):
    """Antes de que Plane guarde el comentario: los "@Nombre" de un empleado AI se vuelven menciones. Si algo sale mal, el
    comentario se publica tal como llegó: la entrega de un empleado AI no se puede perder por esto."""
    try:
        data = request.data
        # Un formulario no se puede cambiar; los empleados AI mandan JSON.
        if isinstance(data, QueryDict) or not isinstance(data, dict):
            return
        html = data.get("comment_html")
        if not isinstance(html, str) or "@" not in html:
            return
        agents = agents_of(slug)
        if request.user.id not in agents:
            return
        rows = ProjectMember.objects.filter(
            workspace__slug=slug, project_id=project_id, is_active=True, member__is_active=True, member__is_bot=False,
        ).values_list("member_id", "member__first_name", "member__last_name", "member__display_name")
        data["comment_html"] = link(html, [Member(str(i), f"{first} {last}".strip(), shown, i in agents) for i, first, last, shown in rows])
    except Exception as e:  # noqa: BLE001
        log_exception(e)


class MentioningCommentViewSet(IssueCommentViewSet):
    """Comentarios de la web. Por acá escriben los empleados AI, y es la ruta que manda los avisos."""

    def create(self, request, slug, project_id, issue_id):
        _link_mentions(request, slug, project_id)
        return super().create(request, slug=slug, project_id=project_id, issue_id=issue_id)


class MentioningCommentKeyEndpoint(IssueCommentListCreateAPIEndpoint):
    """Comentarios de la API pública. Plane no manda avisos desde esta ruta: la mención llega solo a "Te toca"."""

    def post(self, request, slug, project_id, issue_id):
        _link_mentions(request, slug, project_id)
        return super().post(request, slug=slug, project_id=project_id, issue_id=issue_id)
