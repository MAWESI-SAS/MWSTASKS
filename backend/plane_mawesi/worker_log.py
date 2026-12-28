# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Las tareas de Celery que fallan o se reintentan quedan en el log del worker.

La configuración de logs de Plane apaga los loggers que no nombra (`disable_existing_loggers`), entre ellos el de
Celery que escribe el error de una tarea: el worker mostraba solo "received" y una falla no dejaba rastro. Acá se usa
`plane.worker`, que Plane sí manda a la consola. Esta línea no lleva los argumentos (pueden traer correos o textos).
"""
import logging

logger = logging.getLogger("plane.worker")


def on_task_failure(sender=None, task_id=None, exception=None, einfo=None, **kwargs):
    exc_info = (type(exception), exception, exception.__traceback__) if exception is not None else None
    logger.error("Falló la tarea %s [%s]: %s", getattr(sender, "name", sender), task_id, type(exception).__name__,
                 exc_info=exc_info)


def on_task_retry(sender=None, request=None, reason=None, **kwargs):
    logger.warning("Se reintenta la tarea %s [%s]: %s", getattr(sender, "name", sender), getattr(request, "id", None),
                   type(reason).__name__)
