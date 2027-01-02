# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
""""Te toca": lo que espera por una persona, sacado de los datos que ya hay en Plane. No guarda nada.

- ask: alguien la mencionó en un comentario de una tarea abierta. Se va al responder o al cambiarle el estado: aprobar o
  devolver también es contestar.
- review: la tarea está en revisión, el último comentario es de un empleado AI y ella es responsable, o ese comentario la
  nombra. Se va al aprobar o devolver, porque cambia el estado.
- due: está abierta, a su nombre y con la fecha pasada. Se va al cambiar la fecha o terminarla.
- free: como `review`, pero ninguna persona es responsable. La ven todos los del proyecto hasta que alguien la toma.

Una tarea puede estar en más de un grupo si son cosas distintas por hacer. Una entrega que la nombra es una sola: va en
`review`, que es donde se aprueba. Lo de hace más de RECENT_DAYS se muestra aparte y no entra en los contadores.
"""
import datetime as dt
from typing import Iterable, NamedTuple, Optional

from django.db.models import Max, Value
from django.db.models.functions import StrIndex

from plane.db.models import APIToken, Issue, IssueActivity, IssueAssignee, IssueComment, ProjectMember, State

from plane_mawesi.agents import TOKEN_LABEL
from plane_mawesi.recurrence import TZ, today

RECENT_DAYS = 30
CLOSED = ("completed", "cancelled")
# Los estados se reconocen por el nombre, como "Blocked" en dependencies.py: cada proyecto tiene los suyos.
REVIEW = ("in review", "en revisión", "en revision")
APPROVED = ("approved", "aprobada", "aprobado")
PROGRESS = ("in progress", "en curso", "en progreso")


class Item(NamedTuple):
    group: str
    issue_id: object
    day: dt.date
    at: dt.datetime  # lo último que pasó: ordena las del mismo día
    comment_id: Optional[object] = None

    @property
    def old(self) -> bool:
        return (today() - self.day).days > RECENT_DAYS


def is_named(name, names) -> bool:
    return (name or "").strip().lower() in names


class Said(NamedTuple):
    comment_id: object
    actor_id: object
    at: dt.datetime

    @property
    def day(self) -> dt.date:
        return self.at.astimezone(TZ).date()


def _last(comments) -> dict:
    """{tarea: Said} del último comentario de cada tarea."""
    rows = comments.order_by("issue_id", "-created_at").distinct("issue_id").values_list("issue_id", "id", "actor_id", "created_at")
    return {issue_id: Said(*rest) for issue_id, *rest in rows}


def agents_of(slug: str) -> set:
    """Los empleados AI del workspace. Con token apagado también: su trabajo sigue esperando."""
    return set(APIToken.objects.filter(label=TOKEN_LABEL, workspace__slug=slug).values_list("user_id", flat=True))


def waiting(user, projects: Iterable, agents: set) -> list:
    """Lo que espera por `user` en `projects`, lo más nuevo primero."""
    projects = list(projects)
    issues = list(Issue.issue_objects.filter(project_id__in=projects).exclude(state__group__in=CLOSED)
                  .values_list("id", "project_id", "state__name", "target_date", "created_at"))
    if not issues:
        return []
    now, open_ids = today(), [i[0] for i in issues]
    project_of = {i[0]: i[1] for i in issues}
    in_review = {i[0] for i in issues if is_named(i[2], REVIEW)}
    late = {i[0]: (i[3], i[4]) for i in issues if i[3] and i[3] < now}

    # La mención guarda el id de la persona en el HTML; Plane no la deja en otra tabla cuando viene de un comentario.
    # STRPOS y no `contains`: con LIKE, Postgres revisa el texto de todos los comentarios antes de filtrar por tarea.
    asked = _last(IssueComment.objects.filter(issue_id__in=open_ids)
                  .alias(found=StrIndex("comment_html", Value(f'entity_identifier="{user.id}"'))).filter(found__gt=0)
                  .exclude(actor=user))
    for answers in (IssueComment.objects.filter(actor=user), IssueActivity.objects.filter(actor=user, field="state")):
        last_by_me = dict(answers.filter(issue_id__in=asked).order_by().values_list("issue_id").annotate(Max("created_at")))
        asked = {k: v for k, v in asked.items() if k not in last_by_me or last_by_me[k] <= v.at}
    last = _last(IssueComment.objects.filter(issue_id__in=in_review | set(late)))

    owners = {}
    for issue_id, who in IssueAssignee.objects.filter(issue_id__in=in_review | set(late)).values_list("issue_id", "assignee_id"):
        owners.setdefault(issue_id, set()).add(who)
    # Quien ya no está en el proyecto no puede responder por la tarea.
    people = set(ProjectMember.objects.filter(project_id__in=projects, is_active=True).exclude(member_id__in=agents)
                 .values_list("project_id", "member_id"))

    out = []
    for issue_id in in_review:
        said, owned_by = last.get(issue_id), owners.get(issue_id, ())
        if said is None or said.actor_id not in agents:
            continue
        named = issue_id in asked and asked[issue_id].comment_id == said.comment_id
        if named:
            del asked[issue_id]
        if named or user.id in owned_by:
            out.append(Item("review", issue_id, said.day, said.at, said.comment_id))
        elif not any((project_of[issue_id], who) in people for who in owned_by):
            out.append(Item("free", issue_id, said.day, said.at, said.comment_id))
    out += [Item("ask", issue_id, said.day, said.at, said.comment_id) for issue_id, said in asked.items()]
    for issue_id, (day, created) in late.items():
        if user.id in owners.get(issue_id, ()):
            said = last.get(issue_id)
            out.append(Item("due", issue_id, day, said.at if said else created, said.comment_id if said else None))
    return sorted(out, key=lambda i: (i.day, i.at, str(i.issue_id)), reverse=True)


def counts(items: list) -> dict:
    recent = [i.group for i in items if not i.old]
    free = recent.count("free")
    return {"mine": len(recent) - free, "free": free}


def targets(projects: Iterable) -> dict:
    """{proyecto: {approve, send_back}}: el estado al que pasa la tarea al aprobarla o devolverla. Si el proyecto no lo tiene,
    None: la pantalla no ofrece esa acción, en vez de elegir otro estado por su cuenta."""
    out = {}
    for pk, name, project_id in State.objects.filter(project_id__in=projects).order_by("sequence").values_list("id", "name", "project_id"):
        found = out.setdefault(project_id, {"approve": None, "send_back": None})
        for key, names in (("approve", APPROVED), ("send_back", PROGRESS)):
            if found[key] is None and is_named(name, names):
                found[key] = {"id": str(pk), "name": name}
    return out
