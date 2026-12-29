/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import useSWR from "swr";
import { createBatcher } from "../lib/batcher";
import { untilNextMinute } from "../lib/refresh";
import { slaService } from "./service";
import type { TSla } from "./service";

const loadSla = createBatcher<TSla | null>((ws, projectId, ids) => slaService.batch(ws, projectId, ids), null);
const REFRESH_MS = 60_000; // el plazo corre solo: se recalcula cada minuto

/** Clave aparte de la pantalla de ajustes: esa siempre tiene que leer la política al abrirse. Al guardar, actualiza esta. */
export const hasSlaKey = (ws: string, projectId: string) => ["mawesi-sla-on", ws, projectId];

/** ¿El proyecto tiene SLA? Casi ninguno: se pregunta una vez cada 10 minutos en vez de pedir el de cada tarjeta. */
const useHasSla = (ws: string | undefined, projectId: string | null | undefined) => {
  const { data } = useSWR(ws && projectId ? hasSlaKey(ws, projectId) : null, async () => !!(await slaService.policy(ws!, projectId!)), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    dedupingInterval: 600_000,
  });
  return data ?? false;
};

/** SLA de una tarjeta. `version` (estado + prioridad) hace que se recalcule al cambiarlos. */
export const useCardSla = (ws: string | undefined, projectId: string | null | undefined, issueId: string, version: string) => {
  const hasSla = useHasSla(ws, projectId);
  const { data } = useSWR(
    ws && projectId && hasSla ? ["mawesi-sla", ws, projectId, issueId, version] : null,
    () => loadSla(ws!, projectId!, issueId),
    { revalidateOnFocus: false, shouldRetryOnError: false, refreshInterval: () => untilNextMinute() }
  );
  return data ?? null;
};

export const useIssueSla = (ws: string, projectId: string, issueId: string, version: string) =>
  useSWR(["mawesi-sla-issue", ws, projectId, issueId, version], () => slaService.issue(ws, projectId, issueId), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    refreshInterval: REFRESH_MS,
  });
