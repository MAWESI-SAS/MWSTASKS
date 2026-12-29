# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
# Solo cambia lo que hace Django al borrar una lista: no toca la base.
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [("mawesi", "0013_horas_de_tareas_borradas")]

    operations = [
        migrations.AlterField(
            model_name="slapolicy",
            name="module",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="mawesi_sla", to="db.module"),
        ),
    ]
