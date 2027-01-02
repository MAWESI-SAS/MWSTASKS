# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""La franja de una tarea: en qué está el trabajo de un empleado AI. Sale de lo que ya guarda Plane y no guarda nada.

- idle (sin empezar): le toca a un empleado AI y todavía no hizo nada; o una persona se la devolvió y no la retomó.
- working (trabajando): está en curso y la movió o comentó después un empleado AI.
- waiting (espera): un empleado AI mencionó a una persona que no contestó, o entregó y falta aprobar o devolver. Son las
  mismas reglas que "Te toca" (waiting.py): la franja y esa pantalla no pueden decir cosas distintas.
- delivered (entregada): está aprobada o terminada, y trabajó un empleado AI.

Si ningún empleado AI tiene que ver, o el estado no dice de quién es el turno (bloqueada, cancelada, o un nombre que no
conocemos), no hay franja: no se adivina.
"""
import datetime as dt
import re
from typing import NamedTuple, Optional

from django.db.models import Value
from django.db.models.functions import StrIndex

from plane.db.models import Issue, IssueActivity, IssueAssignee, IssueComment, ProjectMember

from plane_mawesi.waiting import APPROVED, PROGRESS, REVIEW, is_named

MENTIONED = re.compile(r'entity_identifier="([0-9a-f-]{36})"')


class Status(NamedTuple):
    state: str
    agent_id: str
    since: dt.datetime
    last_at: Optional[dt.datetime] = None  # lo último que hizo el empleado AI
    people: tuple = ()  # a quiénes espera; vacío: a cualquiera del proyecto
    asked: bool = False  # espera una respuesta; si no, que aprueben o devuelvan
    returned: bool = False  # sin empezar porque una persona la devolvió


def _asked(issue: Issue, agents: set, people: set, acts: list) -> dict:
    """{persona: (empleado AI, cuándo)} de las menciones de empleados AI sin contestar. Contesta quien comenta o cambia el estado."""
    rows = (IssueComment.objects.filter(issue=issue, actor_id__in=agents).alias(found=StrIndex("comment_html", Value("<mention-component")))
            .filter(found__gt=0).order_by("created_at").values_list("actor_id", "created_at", "comment_html"))
    last = {who: (actor, at) for actor, at, html in rows for who in MENTIONED.findall(html) if who in people}
    return {who: said for who, said in last.items() if not any(actor == who and at > said[1] for actor, at in acts)}


def agent_status(issue: Issue, agents: set) -> Optional[Status]:
    group, name = (issue.state.group, issue.state.name) if issue.state else ("backlog", "")
    if group == "cancelled":
        return None
    agents = {str(a) for a in agents}
    text = lambda rows: [(str(actor), *rest) for actor, *rest in rows]
    comments = text(IssueComment.objects.filter(issue=issue).order_by("created_at").values_list("actor_id", "created_at"))
    moves = text(IssueActivity.objects.filter(issue=issue, field="state").order_by("created_at").values_list("actor_id", "created_at", "old_value"))
    owners = [str(i) for i in IssueAssignee.objects.filter(issue=issue).order_by("created_at").values_list("assignee_id", flat=True)]
    mover, since, old = moves[-1] if moves else ("", issue.created_at, "")
    acts = comments + [(actor, at) for actor, at, _ in moves]
    worked = max((a for a in acts if a[0] in agents), key=lambda a: a[1], default=None)
    owner = next((i for i in owners if i in agents), None)
    if worked is None and owner is None:
        return None

    if group == "completed":
        return Status("delivered", worked[0], issue.completed_at or since) if worked else None
    people = {str(i) for i in ProjectMember.objects.filter(project_id=issue.project_id, is_active=True).values_list("member_id", flat=True)} - agents
    asked = _asked(issue, agents, people, acts)
    if is_named(name, REVIEW) and comments and comments[-1][0] in agents:
        actor, at = comments[-1]
        return Status("waiting", actor, at, at, tuple(dict.fromkeys([*(i for i in owners if i in people), *sorted(asked)])))
    if asked:
        actor, at = max(asked.values(), key=lambda said: said[1])
        return Status("waiting", actor, at, at, tuple(sorted(asked)), asked=True)
    if is_named(name, REVIEW):
        return None  # lo último lo dijo una persona: no se sabe de quién es el turno, y "Te toca" tampoco la muestra
    if is_named(name, APPROVED):
        return Status("delivered", worked[0], since) if worked else None
    if is_named(name, PROGRESS):
        if worked and (mover in agents or worked[1] >= since):
            return Status("working", worked[0], since, worked[1])
        returned = is_named(old, REVIEW + APPROVED)
        # En curso, en manos de una persona y sin que un empleado AI la tuviera asignada o la hubiera entregado: no es su turno.
        if owner or (worked and (returned or not any(i in people for i in owners))):
            return Status("idle", owner or worked[0], since, returned=returned)
        return None
    return Status("idle", owner, since) if owner and group in ("backlog", "unstarted", "triage") else None
