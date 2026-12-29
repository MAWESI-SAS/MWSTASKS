/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Cola de guardado por dato (`key`: un campo de una tarea). Los cambios de un mismo dato viajan de a uno y en orden, así
 * dos cambios rápidos quedan los dos. Quien guarda solo toca la pantalla si `latest`: con otro cambio detrás, lo que se
 * ve ya es más nuevo. Si falla el último, `saved` es lo último que sí quedó guardado.
 */
type TResult<T> = { latest: boolean; saved: unknown } & ({ ok: true; value: T } | { ok: false; error: unknown });

export const createSaveQueue = () => {
  const entries = new Map<string, { seq: number; tail: Promise<unknown>; saved: unknown }>();
  /** `before`: lo que había en pantalla antes de este cambio. `save` devuelve cómo quedó el dato. */
  return async <T,>(key: string, before: unknown, save: () => Promise<T>): Promise<TResult<T>> => {
    const entry = entries.get(key) ?? { seq: 0, tail: Promise.resolve(), saved: before };
    entries.set(key, entry);
    const seq = ++entry.seq;
    const request = entry.tail.then(save);
    entry.tail = request.catch(() => undefined);
    try {
      const value = await request;
      entry.saved = value;
      return { ok: true, value, ...done() };
    } catch (error) {
      return { ok: false, error, ...done() };
    }
    function done() {
      const latest = entry.seq === seq;
      if (latest) entries.delete(key);
      return { latest, saved: entry.saved };
    }
  };
};
