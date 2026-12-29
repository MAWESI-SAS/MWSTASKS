# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
from django.apps import AppConfig
from django.db.models.signals import post_save


class PlaneMawesiConfig(AppConfig):
    """Funciones MAWESI sobre Plane CE (horas, campos, SLA, plantillas, repetición, reglas). Vive fuera del código
    de Plane."""

    name = "plane_mawesi"
    label = "mawesi"
    default_auto_field = "django.db.models.BigAutoField"
    PURGE_ENTRY = "check-every-day-to-delete-hard-delete"  # nombre de la purga en el horario de Plane (plane/celery.py)

    def ready(self):
        from plane.celery import app
        from plane.db.models import IssueActivity, IssueSubscriber, Page

        from celery.signals import task_failure, task_postrun, task_prerun, task_retry

        from plane_mawesi.automations import on_activity, on_task_postrun, on_task_prerun
        from plane_mawesi.subscriptions import on_subscriber_created
        from plane_mawesi.worker_log import on_task_failure, on_task_retry

        # Reglas automáticas: se disparan con el historial de Plane (ver automations.py).
        post_save.connect(on_activity, sender=IssueActivity, dispatch_uid="mawesi-automations")
        task_prerun.connect(on_task_prerun, weak=False, dispatch_uid="mawesi-automations-prerun")
        task_postrun.connect(on_task_postrun, weak=False, dispatch_uid="mawesi-automations-postrun")
        # Las fallas de las tareas de Celery quedan en el log del worker (ver worker_log.py).
        task_failure.connect(on_task_failure, weak=False, dispatch_uid="mawesi-worker-failure")
        task_retry.connect(on_task_retry, weak=False, dispatch_uid="mawesi-worker-retry")
        # La purga nocturna de Plane, con las horas a salvo (ver purge.py). El beat copia este horario a la base al arrancar.
        app.conf.beat_schedule[self.PURGE_ENTRY]["task"] = "plane_mawesi.tasks.purge_deleted"
        # El historial de versiones de las páginas de Plane lee `page.description`, que en 1.5 se llama `description_json`:
        # sin esto no se guarda ninguna versión. Se apaga solo cuando Plane lo arregle.
        if not hasattr(Page, "description"):
            Page.description = property(lambda page: page.description_json)
        # Solo sigue una tarea (y le llegan sus correos) quien tiene que ver con ella (ver subscriptions.py).
        post_save.connect(on_subscriber_created, sender=IssueSubscriber, dispatch_uid="mawesi-subscriptions")
