# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Quién sigue una tarea (y le llegan sus correos): solo quien tiene que ver con ella.

Plane manda los avisos a los suscriptores de la tarea que son miembros del proyecto, y suscribe solo a CUALQUIERA que
haga algo en la tarea (cambiar una fecha, una etiqueta, el estado). Así, un cambio chico ataba a la persona para
siempre, y la migración desde ClickUp (que actuó con el usuario de Mauricio) lo dejó suscripto a las 14.466 tareas.

Regla MAWESI: una suscripción automática se queda solo si la persona
- es responsable de la tarea,
- la creó,
- fue mencionada en ella, o
- comentó en ella (los comentarios que copió la migración no cuentan).

Lo demás no suscribe. "Suscribirme" a mano y los responsables (Plane los suscribe con su propio usuario como autor) no
se tocan: la regla mira solo las suscripciones que crea el proceso de avisos de Plane, que no tienen autor
(`created_by` vacío: corre en celery, sin pedido).

Se aplica en el momento (`on_subscriber_created`, señal de `IssueSubscriber`) y, una vez, a lo que ya había
(`manage.py mawesi_prune_subscriptions`).
"""
from django.db.models import Exists, F, OuterRef, Q

from plane.db.models import IssueAssignee, IssueComment, IssueMention, IssueSubscriber


def participant_q():
    """Q sobre IssueSubscriber: la persona tiene que ver con la tarea."""
    return Q(issue__created_by=F("subscriber")) | Q(
        Exists(IssueAssignee.objects.filter(issue=OuterRef("issue"), assignee=OuterRef("subscriber"), deleted_at__isnull=True))
    ) | Q(
        Exists(IssueMention.objects.filter(issue=OuterRef("issue"), mention=OuterRef("subscriber")))
    ) | Q(
        Exists(IssueComment.objects.filter(issue=OuterRef("issue"), actor=OuterRef("subscriber"), deleted_at__isnull=True)
               .exclude(external_source="clickup"))
    )


def automatic():
    """Suscripciones que creó Plane solo (sin autor), no las de "Suscribirme" ni las de responsables."""
    return IssueSubscriber.objects.filter(created_by__isnull=True)


def droppable():
    """Suscripciones automáticas de quien no tiene que ver con la tarea."""
    return automatic().exclude(participant_q())


def on_subscriber_created(sender, instance, created, **kwargs):
    if not created or instance.created_by_id is not None:
        return
    if not droppable().filter(pk=instance.pk).exists():
        return
    # Recién creada y sin hijos: se borra de verdad (all_objects: sin el borrado suave ni la cascada de Plane), para que
    # la próxima acción de la misma persona no deje otra fila borrada.
    IssueSubscriber.all_objects.filter(pk=instance.pk).delete()
