/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Reloj compartido para lo que se vuelve a pedir cada minuto en las tarjetas (`refreshInterval` de SWR). Con un reloj por
 * tarjeta, cada una pedía a su hora y `batcher.ts` casi no juntaba nada. Así vencen todas juntas y sale un solo pedido.
 */
const MINUTE = 60_000;
/** Cada pestaña a su segundo: si no, todas las personas pedirían en el mismo instante. */
const PHASE = Math.random() * MINUTE;

/** Cuánto falta para el próximo refresco. Con menos de 5 s se espera al siguiente: el dato es recién pedido. */
export const untilNextMinute = (now = Date.now(), phase = PHASE) => {
  const left = MINUTE - ((now + phase) % MINUTE);
  return left < 5_000 ? left + MINUTE : left;
};
