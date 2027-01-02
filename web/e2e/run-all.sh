#!/usr/bin/env bash
# Corre los E2E en orden sobre un workspace nuevo (smoke crea el workspace; worklog espera la tarea vacía).
# Uso: CHROME=<ruta-opcional> web/e2e/run-all.sh <carpeta-capturas>
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:?carpeta de capturas}"
mkdir -p "$OUT"
export RUN="${RUN:-$(date +%s)}"
for t in smoke worklog report datos fields theme auth clickup table table_big folders wiki sla templates recurrence automations relations project_logo profile estimate board capacity flow code dependencies work_item_types analytics api_docs cli workload language detail agent waiting design; do
  echo "== $t (RUN=$RUN)"
  python3 "$DIR/$t.py" "$OUT"
done
