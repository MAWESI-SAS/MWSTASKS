/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Geometría del mapa del Inicio: una fila por persona o empleado AI, una columna por día y una línea por tarea, que pasa
 * por la fila de quien la tuvo cada día. Todas llegan al borde derecho, donde está su nombre: las cerradas, punteadas.
 */
import type { TPoint } from "./trip-path";

/** Días seguidos de una tarea en una fila. `rest`: ya estaba cerrada, solo lleva la línea hasta su nombre. */
export type TStay = { task: number; who: string; from: number; to: number; rest: boolean; slot: number };
export type TRow = { who: string; top: number; height: number; slots: number };

/**
 * Las que se dibujan cuando se ven los días desde `skip`. Con todos los días, `tasks`. Con menos, salen las que se cerraron
 * antes y su lugar lo toman las siguientes (`more`), hasta completar las mismas.
 */
export const choose = <T extends { path: (string | null)[] }>(tasks: T[], more: T[], skip: number): T[] =>
  (skip ? [...tasks, ...more] : tasks).filter(({ path }) => path.slice(skip).some(Boolean)).slice(0, tasks.length);

export const stays = (path: (string | null)[], task: number): TStay[] => {
  const out: TStay[] = [];
  path.forEach((holder, day) => {
    const last = out[out.length - 1];
    const who = holder ?? last?.who;
    if (!who) return; // todavía no existía
    const rest = holder === null;
    if (last && last.who === who && last.rest === rest) last.to = day;
    else out.push({ task, who, from: day, to: day, rest, slot: 0 });
  });
  return out;
};

/** Personas, "yo" y empleados AI, de arriba a abajo: quien mira queda en el medio, entre los dos grupos. */
export const order = (ids: string[], me: string, isAi: (id: string) => boolean): string[] => {
  const kind = (id: string) => (id === me ? 1 : isAi(id) ? 2 : 0);
  return [...new Set(ids)].map((id, i) => ({ id, i })).sort((a, b) => kind(a.id) - kind(b.id) || a.i - b.i).map(({ id }) => id);
};

/** Le da a cada estadía un renglón libre de su fila y a cada fila su altura. Primero las que llegan al borde, para que sus
 * nombres queden juntos. */
export const lay = (all: TStay[][], rows: string[], days: number, pitch: number, gap: number): TRow[] => {
  const taken = new Map<string, { from: number; to: number }[][]>(rows.map((who) => [who, []]));
  const spans = all.flatMap((line) =>
    line
      .filter((s) => !s.rest)
      .map((stay) => {
        const rest = line.find((s) => s.rest && s.from === stay.to + 1); // la parte punteada sigue en el mismo renglón
        return { from: stay.from, to: rest?.to ?? stay.to, who: stay.who, parts: rest ? [stay, rest] : [stay] };
      })
  );
  spans.sort((a, b) => Number(b.to === days - 1) - Number(a.to === days - 1) || a.from - b.from);
  for (const span of spans) {
    const slots = taken.get(span.who);
    if (!slots) continue;
    let slot = slots.findIndex((used) => used.every((s) => s.to < span.from || s.from > span.to));
    if (slot < 0) slot = slots.push([]) - 1;
    slots[slot].push(span);
    for (const part of span.parts) part.slot = slot;
  }
  let top = 0;
  return rows.map((who) => {
    const slots = Math.max(1, taken.get(who)?.length ?? 0);
    const row = { who, top, height: Math.max(slots * pitch, 30), slots };
    top += row.height + gap;
    return row;
  });
};

export const levelOf = (stay: TStay, row: TRow, pitch: number): number => row.top + (row.height - row.slots * pitch) / 2 + (stay.slot + 0.5) * pitch;

/** Los puntos de una tarea, para strokes(). Una línea que nace un día empieza un poco adentro de su columna. */
export const points = (list: TStay[], rows: Map<string, TRow>, pitch: number, left: number, column: number): TPoint[] =>
  list.map((s, i) => ({
    from: left + s.from * column + (i === 0 && s.from > 0 ? column * 0.2 : 0),
    to: left + (s.to + 1) * column - (list[i + 1]?.rest ? column * 0.4 : 0),
    level: levelOf(s, rows.get(s.who)!, pitch),
  })).map((p, i, line) => (i > 0 ? { ...p, from: line[i - 1].to } : p));
