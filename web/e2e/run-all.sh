#!/usr/bin/env bash
# Corre los E2E en orden sobre un workspace nuevo (smoke crea el workspace; worklog espera la tarea vacía).
# Uso: CHROME=<ruta-opcional> web/e2e/run-all.sh <carpeta-capturas>
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:?carpeta de capturas}"
mkdir -p "$OUT"
export RUN="${RUN:-$(date +%s)}"
# Plane admite 30 pedidos anónimos por minuto por IP y la suite sale de una sola: una prueba que abre muchas pantallas dejaba
# a la siguiente sin poder iniciar sesión (429 en /auth/get-csrf-token/). Cada prueba arranca con la cuenta en cero.
REDIS="$(docker ps --filter "label=com.docker.compose.project=plane-mawesi-full" --filter "label=com.docker.compose.service=plane-redis" --format '{{.Names}}' | head -1)"
for t in smoke worklog report datos fields theme auth clickup table table_big folders wiki sla templates recurrence automations relations project_logo profile estimate board capacity flow code dependencies work_item_types analytics api_docs cli workload language detail agent waiting design; do
  echo "== $t (RUN=$RUN)"
  docker exec "$REDIS" sh -c 'for k in $(valkey-cli --scan --pattern "*throttle_*"); do valkey-cli del "$k"; done' >/dev/null
  python3 "$DIR/$t.py" "$OUT"
done
