/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Qué filas y qué columnas de campos se dibujan. Las filas miden todas lo mismo y las columnas de campos también, así que
 * alcanza con una cuenta: lo que se ve, un poco de más a cada lado (tapa el hueco al desplazar rápido) y lo que tiene el
 * foco (si se desmontara, se perdería lo que alguien está escribiendo).
 * La lista virtual de Plane no sirve acá: usa `div` con posición absoluta y rompe `<tr>` y las columnas fijas.
 */
export const ROW_HEIGHT = 40;
export const PROPERTY_WIDTH = 176;

export type TRange = { first: number; last: number };
/** Una fila (o columna), o un hueco de `gap` que no se dibujan. */
export type TSlot = { index: number } | { gap: number };

/** Desde `offset` se ven `length` píxeles de cosas que miden `size`. `last` no se incluye y puede pasarse del total. */
const visible = (offset: number, length: number, size: number, extra: number): TRange => ({
  first: Math.max(0, Math.floor(offset / size) - extra),
  last: Math.max(0, Math.ceil((offset + length) / size) + extra),
});
export const visibleRows = (scrollTop: number, height: number) => visible(scrollTop, height, ROW_HEIGHT, 4);
/** `offset` negativo: todavía se ven las columnas que van antes de los campos. */
export const visibleProperties = (offset: number, width: number) => visible(offset, width, PROPERTY_WIDTH, 1);

/** Lo que se dibuja y los huecos, en orden y sin perder nada: siempre suman `count`. `pinned` < 0 si no hay foco. */
export const slotsOf = ({ first, last }: TRange, count: number, pinned = -1): TSlot[] => {
  const end = Math.min(last, count);
  const start = Math.min(first, end);
  const shown = Array.from({ length: end - start }, (_, i) => start + i);
  if (pinned >= 0 && pinned < count) {
    if (pinned < start) shown.unshift(pinned);
    else if (pinned >= end) shown.push(pinned);
  }
  const slots: TSlot[] = [];
  let next = 0;
  for (const index of shown) {
    if (index > next) slots.push({ gap: index - next });
    slots.push({ index });
    next = index + 1;
  }
  if (count > next) slots.push({ gap: count - next });
  return slots;
};
