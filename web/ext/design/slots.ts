/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El título y los datos de la tarea los sigue dibujando Plane, con su lógica, pero en el diseño nuevo se ven dentro de la
 * banda. La banda ofrece un lugar por tarea y el envoltorio de cada pieza la lleva ahí con un portal. Si no hay lugar
 * (vista rápida, modal, diseño anterior), la pieza queda donde Plane la puso.
 */
import { useSyncExternalStore } from "react";

const places = new Map<string, HTMLElement>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export type TSlot = "title" | "meta";

/** Para el `ref` del lugar. Usar siempre con la misma tarea (useMemo) o React lo suelta y lo toma en cada dibujo. */
export const slotRef = (slot: TSlot, issueId: string) => (el: HTMLElement | null) => {
  const key = `${slot}:${issueId}`;
  if (el) places.set(key, el);
  else places.delete(key);
  tell();
};

export const useSlot = (slot: TSlot, issueId: string) =>
  useSyncExternalStore(subscribe, () => places.get(`${slot}:${issueId}`) ?? null, () => null);
