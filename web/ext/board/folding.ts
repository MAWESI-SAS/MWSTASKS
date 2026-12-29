/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Qué columnas del tablero se ven plegadas. Las vacías arrancan plegadas. En la lista que guarda Plane
 * (`collapsedGroups.group_by`) `<estado>` es "la plegó" y `open:<estado>`, "la abrió": por eso una columna vacía que
 * alguien abrió sigue abierta cuando recibe la primera tarjeta.
 */
const opened = (id: string) => `open:${id}`;

const isFolded = (stored: string[], id: string, empty: boolean) => stored.includes(id) || (empty && !stored.includes(opened(id)));

export const foldedColumns = (ids: string[], stored: string[], isEmpty: (id: string) => boolean): string[] =>
  ids.filter((id) => isFolded(stored, id, isEmpty(id)));

/** Valores que hay que poner o sacar de la lista guardada para plegar o abrir la columna. */
export const toggleColumn = (stored: string[], id: string, empty: boolean): string[] => {
  const wanted = isFolded(stored, id, empty) ? (empty ? [opened(id)] : []) : empty ? [] : [id];
  return [id, opened(id)].filter((v) => stored.includes(v) !== wanted.includes(v));
};
