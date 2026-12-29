# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Purga nocturna: elimina de la base lo que se borró hace más de HARD_DELETE_AFTER_DAYS (60 días).

La purga de Plane (`hard_delete`) no termina: el historial de la tarea y el de los comentarios apuntan a lo que elimina
(relaciones DO_NOTHING) y la base la frena, así que nunca llega a lo que sigue. Y cuando llega, borra en cadena: se
lleva las horas de la tarea y las hijas vivas de una madre borrada en grupo.

Esta corre en su lugar, a la misma hora (apps.py cambia la tarea de esa entrada del horario):
1. `prepare`: guarda en las horas el nombre y el número de la tarea y las suelta; suelta las hijas vivas; elimina el
   historial de las tareas que se van.
2. Llama a la de Plane.
3. Si algo vivo (tarea, Página, comentario u hora) ya no está, deshace todo y falla: queda en el log del worker y no se
   pierde nada. Todo va en una sola transacción.

Las horas de una tarea borrada se conservan (decisión del 2026-12-28): sirven para facturar aunque la tarea ya no exista.
Las de un proyecto borrado se van con el proyecto. Una tarea viva en un estado vencido también frena la purga: hay que
pasarla a otro estado.
"""
import datetime as dt
import logging

from django.conf import settings
from django.db import connection, transaction
from django.db.models import OuterRef, Q, Subquery
from django.utils import timezone

from plane.bgtasks.deletion_task import hard_delete
from plane.db.models import Issue, IssueActivity, IssueComment, Page

from plane_mawesi.models import Worklog

logger = logging.getLogger("plane.worker")


class PurgeAborted(RuntimeError):
    pass


def _live():
    """Lo que la purga no puede tocar: {modelo: ids}. Lo de un proyecto borrado se va con el proyecto."""
    ok = {"project__deleted_at__isnull": True}
    return {
        Issue: set(Issue.objects.filter(**ok).values_list("pk", flat=True)),
        IssueComment: set(IssueComment.objects.filter(issue__deleted_at__isnull=True, **ok).values_list("pk", flat=True)),
        Page: set(Page.objects.filter(workspace__deleted_at__isnull=True).values_list("pk", flat=True)),
        Worklog: set(Worklog.objects.filter(**ok).values_list("pk", flat=True)),
    }


def _doomed(cutoff) -> set:
    """Tareas que se van a eliminar: las vencidas y, aunque no hayan vencido, las ya borradas que se van en cadena con su
    madre o con un estado vencido."""
    expired = Q(deleted_at__lt=cutoff) | Q(deleted_at__isnull=False, state__deleted_at__lt=cutoff)
    ids, level = set(), set(Issue.all_objects.filter(expired).values_list("pk", flat=True))
    while level:
        ids |= level
        level = set(Issue.all_objects.filter(parent_id__in=level, deleted_at__isnull=False).values_list("pk", flat=True)) - ids
    return ids


def prepare(cutoff) -> dict:
    doomed = _doomed(cutoff)
    task = Issue.all_objects.filter(pk=OuterRef("issue_id"))
    return {
        "tareas": len(doomed),
        "hijas_sueltas": Issue.objects.filter(parent_id__in=doomed).update(parent=None),
        "horas_conservadas": Worklog.all_objects.filter(issue_id__in=doomed).update(
            task_name=Subquery(task.values("name")[:1]), task_sequence=Subquery(task.values("sequence_id")[:1]), issue=None),
        "historial": IssueActivity.all_objects.filter(issue_id__in=doomed).delete()[0],
        "historial_sin_comentario": IssueActivity.all_objects.filter(
            Q(issue_comment__deleted_at__lt=cutoff) | Q(issue_comment__parent__deleted_at__lt=cutoff)).update(issue_comment=None),
    }


def run() -> dict:
    cutoff = timezone.now() - dt.timedelta(days=settings.HARD_DELETE_AFTER_DAYS)
    with transaction.atomic():
        before = _live()
        done = prepare(cutoff)
        hard_delete()
        for model, ids in before.items():
            lost = ids - set(model.all_objects.values_list("pk", flat=True))
            if lost:
                raise PurgeAborted(f"La purga se llevaba {len(lost)} filas vivas de {model.__name__}: {sorted(map(str, lost))[:5]}")
        # La base revisa las relaciones DO_NOTHING recién al cerrar la transacción: se piden ahora para que el error salga acá.
        connection.check_constraints()
    logger.info("Purga terminada: %s", done)
    return done
