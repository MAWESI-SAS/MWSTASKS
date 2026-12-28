/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Cambios en grupo de la Tabla. Cada tarea se guarda con su propio PATCH a la API de Plane (el mismo que usa la celda),
 * así cada una pasa por permisos, dependencias, historial, avisos y reglas igual que un cambio a mano.
 * Pocos pedidos a la vez para no saturar el servidor con selecciones grandes.
 */

/** Con más tareas que estas se pide confirmación: no hay un botón para deshacer. */
export const CONFIRM_ABOVE = 20;

/** Corre `fn` sobre cada ítem con `limit` pedidos a la vez. Devuelve los ítems que fallaron. */
export async function runLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<unknown>, onProgress?: (done: number) => void): Promise<T[]> {
  const failed: T[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await fn(item);
      } catch {
        failed.push(item);
      }
      onProgress?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return failed;
}
