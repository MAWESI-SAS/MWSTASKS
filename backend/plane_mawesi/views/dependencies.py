# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Dependencias: las vistas de Plane que cambian el estado de una tarea o crean relaciones, con el control de
dependencias antes (ver plane_mawesi/dependencies.py). Se montan en urls.py ANTES que las de Plane, en las mismas rutas.

Respuesta cuando algo frena el cambio: 409 {"error": "...", "mawesi": "dependency_blocked", "blockers": [...]}. La web
(ext/dependencies/blocked-toast.ts) la muestra como aviso; Plane deshace solo el cambio que ya había pintado.
"""
import uuid

from rest_framework import status
from rest_framework.response import Response

from plane.api.views import IssueDetailAPIEndpoint, IssueRelationListCreateAPIEndpoint
from plane.app.permissions import ROLE
from plane.app.views import IssueRelationViewSet, IssueViewSet
from plane.app.views.base import BaseAPIView as PlaneSessionAPIView
from plane.db.models import Issue, Project

from plane_mawesi import dependencies as D
from plane_mawesi import services
from plane_mawesi.views.properties import FORBIDDEN, READ_ROLES

MAX_BATCH = 500


def _blocked(request, slug, project_id, pk, via_api_key):
    """409 si una dependencia frena el cambio. A quien no puede editar la tarea lo rechaza Plane."""
    new_state = request.data.get("state_id", request.data.get("state"))
    role = services.project_role(request.user, slug, project_id) if new_state else None
    if role is None:
        return None
    issue = Issue.issue_objects.filter(workspace__slug=slug, project_id=project_id, pk=pk).select_related("project").first()
    if issue is None or (role == ROLE.GUEST.value and issue.created_by_id != request.user.id):
        return None
    found = D.guard(issue, new_state, request.user, via_api_key=via_api_key)
    if not found:
        return None
    return Response({"error": D.message(found), "mawesi": "dependency_blocked", "blockers": found}, status=status.HTTP_409_CONFLICT)


def _relation_denied(request, slug, project_id, issue_id):
    """Respuesta que frena la dependencia pedida (otro proyecto sin acceso, o cierra un círculo), o None. Las demás
    relaciones ("relacionada con", "duplicada") no mueven ni frenan nada: van directo a Plane."""
    rtype, others = request.data.get("relation_type"), request.data.get("issues")
    if rtype not in D.REQUESTED or not isinstance(others, list):
        return None
    if services.project_role(request.user, slug, project_id) not in READ_ROLES:
        return None  # lo rechaza Plane
    issue = Issue.issue_objects.filter(workspace__slug=slug, project_id=project_id, pk=issue_id).first()
    if issue is None:
        return None
    try:
        others = {str(uuid.UUID(str(o))) for o in others}
    except ValueError:
        return Response({"error": "Ids inválidos."}, status=status.HTTP_400_BAD_REQUEST)
    projects = Project.objects.filter(pk__in=Issue.objects.filter(workspace__slug=slug, pk__in=others).values("project_id"))
    if any(services.project_role(request.user, slug, p.id) not in READ_ROLES for p in projects.exclude(pk=project_id)):
        return Response({"error": "Para crear una dependencia hay que ser miembro de los proyectos de las dos tareas.",
                         "mawesi": "dependency_forbidden"}, status=status.HTTP_403_FORBIDDEN)
    # Tarea de la URL dependiente: hay círculo si alguna de las otras ya la espera, y al revés.
    url_is_dependent = D.REQUESTED[rtype][1]
    if others & D.reach(D.graph(issue.workspace_id, reverse=not url_is_dependent), issue.id):
        return Response({"error": "Esa dependencia cierra un círculo: una tarea terminaría esperándose a sí misma.",
                         "mawesi": "dependency_cycle"}, status=status.HTTP_400_BAD_REQUEST)
    return None


# Los métodos de Plane llevan decoradores de permisos que leen slug/project_id de los argumentos con nombre.
class GuardedIssueViewSet(IssueViewSet):
    """Detalle de tarea de la web (tablero, lista, peek, detalle): PATCH con control de dependencias.
    Como en Plane, no hay `update`: PUT responde 405."""

    def partial_update(self, request, slug, project_id, pk=None):
        return _blocked(request, slug, project_id, pk, False) or super().partial_update(request, slug=slug, project_id=project_id, pk=pk)


class GuardedIssueDetailKeyEndpoint(IssueDetailAPIEndpoint):
    """Detalle de tarea de la API pública (empleados AI, integraciones)."""

    def patch(self, request, slug, project_id, pk):
        return _blocked(request, slug, project_id, pk, True) or super().patch(request, slug=slug, project_id=project_id, pk=pk)


class GuardedIssueRelationViewSet(IssueRelationViewSet):
    def create(self, request, slug, project_id, issue_id):
        return _relation_denied(request, slug, project_id, issue_id) or super().create(request, slug=slug, project_id=project_id, issue_id=issue_id)


class GuardedIssueRelationKeyEndpoint(IssueRelationListCreateAPIEndpoint):
    def post(self, request, slug, project_id, issue_id):
        return _relation_denied(request, slug, project_id, issue_id) or super().post(request, slug=slug, project_id=project_id, issue_id=issue_id)


class DependencyStatusEndpoint(PlaneSessionAPIView):
    """GET ?issue_ids=a,b → {issue_id: {"blocked_by": [...], "conflict": bool}} solo de las bloqueadas o con fechas
    que chocan (para las tarjetas)."""

    def get(self, request, slug, project_id):
        if services.project_role(request.user, slug, project_id) not in READ_ROLES:
            return FORBIDDEN()
        ids = [i for i in request.GET.get("issue_ids", "").split(",") if i][:MAX_BATCH]
        if not ids:
            return Response({})
        try:
            issues = list(Issue.issue_objects.filter(workspace__slug=slug, project_id=project_id, pk__in=ids).select_related("state"))
        except Exception:  # noqa: BLE001 - ids mal formados
            return Response({"error": "Ids inválidos."}, status=status.HTTP_400_BAD_REQUEST)
        conflicts = D.date_conflicts(issues)
        # Sin empezar: lo que no la deja empezar. En curso: lo que no la deja terminar.
        groups = {i.id: i.state.group if i.state else "backlog" for i in issues}
        blocked = D.blockers_of({i: "completed" if g == "started" else "started" for i, g in groups.items() if g not in D.RESOLVED})
        return Response({i: {"blocked_by": blocked.get(i, []), "conflict": i in conflicts} for i in {*blocked, *conflicts}})
