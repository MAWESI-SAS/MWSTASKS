# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Aplica una vez, a lo que ya existe, la regla de `plane_mawesi/subscriptions.py`: saca las suscripciones automáticas de
quien no tiene que ver con la tarea (no es responsable, no la creó, no fue mencionado y no comentó). Desde ahí la
regla se cumple sola en cada aviso.

  docker compose exec -T mwstasks-api python manage.py mawesi_prune_subscriptions --workspace mawesi           (solo cuenta)
  docker compose exec -T mwstasks-api python manage.py mawesi_prune_subscriptions --workspace mawesi --apply   (las saca)

Con `--apply` escribe antes en stdout un JSON con las filas que saca (`id`, `issue`, `subscriber`), para poder volver
atrás. Se sacan con borrado suave (`deleted_at`), nunca con `.delete()`.
"""
import json
from collections import Counter

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from plane_mawesi.subscriptions import droppable


class Command(BaseCommand):
    help = "Saca las suscripciones automáticas de quien no tiene que ver con la tarea."

    def add_arguments(self, parser):
        parser.add_argument("--workspace", required=True)
        parser.add_argument("--apply", action="store_true", help="Sin esto, solo cuenta.")

    def handle(self, *args, workspace, apply, **options):
        qs = droppable().filter(workspace__slug=workspace)
        rows = list(qs.values("id", "issue_id", "subscriber_id", "subscriber__email"))
        by = Counter(r["subscriber__email"] for r in rows)
        self.stderr.write(f"Suscripciones automáticas de quien no tiene que ver con la tarea: {len(rows)}")
        for email, n in by.most_common(15):
            self.stderr.write(f"  {email}: {n}")
        if not apply:
            self.stderr.write("Solo cuenta. Con --apply las saca.")
            return
        self.stdout.write(json.dumps([{"id": str(r["id"]), "issue": str(r["issue_id"]), "subscriber": str(r["subscriber_id"])}
                                      for r in rows]))
        with transaction.atomic():
            n = qs.model.objects.filter(pk__in=[r["id"] for r in rows]).update(deleted_at=timezone.now())
        self.stderr.write(f"Sacadas: {n}")
