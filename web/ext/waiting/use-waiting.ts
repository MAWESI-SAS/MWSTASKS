/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * La lista y el contador del menú salen del mismo pedido al servidor. Cuando la lista cambia, el contador también, sin
 * esperar su turno.
 */
import { useEffect } from "react";
import useSWR, { useSWRConfig } from "swr";
import { waitingService } from "./service";

const countKey = (ws: string) => ["mawesi-waiting-count", ws];
const options = { refreshInterval: 120_000, shouldRetryOnError: false };

export const useWaitingCount = (ws: string | undefined, enabled = true) =>
  useSWR(ws && enabled ? countKey(ws) : null, () => waitingService.counts(ws ?? ""), options).data?.mine ?? 0;

export const useWaiting = (ws: string) => {
  const { mutate } = useSWRConfig();
  const list = useSWR(ws ? ["mawesi-waiting", ws] : null, () => waitingService.list(ws), options);
  const counts = list.data?.counts;
  useEffect(() => {
    if (counts) void mutate(countKey(ws), counts, { revalidate: false });
  }, [mutate, ws, counts]);
  return list;
};
