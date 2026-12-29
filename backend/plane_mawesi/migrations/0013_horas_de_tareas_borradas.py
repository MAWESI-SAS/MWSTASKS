# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Devuelve las horas que se borraron en cadena al borrar su tarea. Quien borra un registro de horas lo elimina de la
base, así que un registro con `deleted_at` solo puede venir de esa cadena. Las de un proyecto borrado no se tocan."""
from django.db import migrations

RESTORE = """
UPDATE mawesi_worklogs w SET deleted_at = NULL
FROM issues i, projects p
WHERE i.id = w.issue_id AND p.id = w.project_id
  AND w.deleted_at IS NOT NULL AND i.deleted_at IS NOT NULL AND p.deleted_at IS NULL
"""


class Migration(migrations.Migration):
    dependencies = [("mawesi", "0012_worklogs_sin_tarea")]
    operations = [migrations.RunSQL(RESTORE, migrations.RunSQL.noop)]
