/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { matches } from "../ext/board/card-rules.ts";
import { foldedColumns, toggleColumn } from "../ext/board/folding.ts";

const today = new Date(2026, 11, 29, 10);
const rule = (conditions: object) => ({ name: "r", color: "red", enabled: true, conditions }) as never;
const due = (target_date: string | null, priority = "none") => ({ target_date, priority });

test("regla «está vencida» y «vence en N días»: alcanza con una de las dos", () => {
  const both = rule({ overdue: true, due_in_days: 3 });
  assert.equal(matches(both, due("2026-12-20"), today), true);
  assert.equal(matches(both, due("2026-12-31"), today), true);
  assert.equal(matches(both, due("2027-01-10"), today), false);
  assert.equal(matches(both, due(null), today), false);
  assert.equal(matches(rule({ overdue: true, due_in_days: 3, priorities: ["high"] }), due("2026-12-31"), today), false);
  assert.equal(matches(rule({ overdue: true }), due("2026-12-31"), today), false);
  assert.equal(matches(rule({ due_in_days: 3 }), due("2026-12-20"), today), false);
});

/** Aplica los cambios como el `handleCollapsedGroups` de Plane: cada uno pone o saca un valor de la lista guardada. */
const click = (stored: string[], id: string, count: number) =>
  toggleColumn(stored, id, count === 0).reduce((s, v) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]), stored);
const folded = (stored: string[], counts: Record<string, number>) => foldedColumns(Object.keys(counts), stored, (id) => counts[id] === 0);

test("columnas: la vacía arranca plegada y, si se abrió a mano, no se cierra al recibir una tarjeta", () => {
  assert.deepEqual(folded([], { a: 0, b: 2 }), ["a"]);
  const opened = click([], "a", 0);
  assert.deepEqual(folded(opened, { a: 0, b: 2 }), []);
  assert.deepEqual(folded(opened, { a: 1, b: 2 }), []); // se soltó la primera tarjeta: sigue abierta
});

test("columnas: el botón de plegar funciona en las dos direcciones, con y sin tareas", () => {
  for (const n of [0, 3]) {
    const start = folded([], { a: n });
    const once = click([], "a", n);
    assert.notDeepEqual(folded(once, { a: n }), start);
    assert.deepEqual(folded(click(once, "a", n), { a: n }), start);
  }
  const withCards = click([], "a", 3); // plegada con tareas
  assert.deepEqual(folded(withCards, { a: 0 }), ["a"]);
});
