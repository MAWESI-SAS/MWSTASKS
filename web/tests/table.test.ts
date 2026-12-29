/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { untilNextMinute } from "../ext/lib/refresh.ts";
import { filterRows, formatSort, parseSort, sortRows } from "../ext/table/rows.ts";
import type { TTableProperty, TTableRow } from "../ext/table/service.ts";
import { PROPERTY_WIDTH, ROW_HEIGHT, slotsOf, visibleProperties, visibleRows } from "../ext/table/window.ts";

const row = (sequence_id: number, more: Partial<TTableRow> = {}): TTableRow => ({
  id: `t${sequence_id}`, sequence_id, name: `Tarea ${sequence_id}`, state_id: null, priority: "none", start_date: null, target_date: null,
  parent_id: null, assignee_ids: [], module_ids: [], minutes: 0, values: {}, ...more,
});
const ids = (rows: TTableRow[]) => rows.map((r) => r.sequence_id);
const context = { properties: [] as TTableProperty[], states: {}, options: new Map(), userName: (id: string) => id };

test("filas visibles: pocas, sin perder ninguna y con la fila del foco siempre dibujada", () => {
  const total = (slots: ReturnType<typeof slotsOf>) => slots.reduce((n, s) => n + ("gap" in s ? s.gap : 1), 0);
  const drawn = (slots: ReturnType<typeof slotsOf>) => slots.flatMap((s) => ("index" in s ? [s.index] : []));
  for (const top of [0, 13, 4_000, 865 * ROW_HEIGHT - 700, 1e6])
    for (const pinned of [-1, 0, 100, 864, 900]) {
      const slots = slotsOf(visibleRows(top, 700), 865, pinned);
      assert.equal(total(slots), 865, `${top}/${pinned}`);
      assert.ok(drawn(slots).length <= 32, `${drawn(slots).length} filas`);
      assert.deepEqual(drawn(slots), [...new Set(drawn(slots))].sort((a, b) => a - b));
      if (pinned >= 0 && pinned < 865) assert.ok(drawn(slots).includes(pinned));
    }
  const seen = drawn(slotsOf(visibleRows(100 * ROW_HEIGHT, 700), 865));
  assert.ok(seen.includes(100) && seen.includes(117)); // la primera y la última que se ven
  assert.deepEqual(slotsOf(visibleRows(0, 700), 0), []);
  assert.deepEqual(slotsOf({ first: 0, last: 99 }, 2), [{ index: 0 }, { index: 1 }]);
});

test("columnas de campos: solo las que se ven; antes de llegar a ellas, casi ninguna", () => {
  const drawn = (offset: number, width: number) => slotsOf(visibleProperties(offset, width), 18).flatMap((s) => ("index" in s ? [s.index] : []));
  assert.deepEqual(drawn(-680, 700), [0, 1]); // asoman 20 px de la primera
  assert.deepEqual(drawn(-2_000, 700), []); // pantalla angosta: ni se acercan
  assert.deepEqual(drawn(5 * PROPERTY_WIDTH, 2 * PROPERTY_WIDTH), [4, 5, 6, 7]);
  assert.deepEqual(drawn(16 * PROPERTY_WIDTH, 700), [15, 16, 17]);
});

test("orden: estados según el flujo, vacíos al final en los dos sentidos", () => {
  const states = { b: { order: 1 }, a: { order: 2 } };
  const rows = [row(1, { state_id: "a" }), row(2), row(3, { state_id: "b" })];
  assert.deepEqual(ids(sortRows(rows, { key: "state", desc: false }, { ...context, states })), [3, 1, 2]);
  assert.deepEqual(ids(sortRows(rows, { key: "state", desc: true }, { ...context, states })), [1, 3, 2]);
  assert.deepEqual(ids(rows), [1, 2, 3]); // no cambia la lista original
  const due = [row(1, { target_date: "2027-02-01" }), row(2), row(3, { target_date: "2027-01-01" })];
  assert.deepEqual(ids(sortRows(due, { key: "due", desc: true }, context)), [1, 3, 2]);
  assert.deepEqual(ids(sortRows([row(1, { priority: "low" }), row(2), row(3, { priority: "urgent" })], { key: "priority", desc: true }, context)), [3, 1, 2]);
});

test("orden por campo propio: número como número, opción por su nombre", () => {
  const properties: TTableProperty[] = [{ id: "n", name: "N", type: "number", options: [] }, { id: "s", name: "S", type: "select", options: [] }];
  const options = new Map([["x", { name: "Zeta", color: "" }], ["y", { name: "Alfa", color: "" }]]);
  const rows = [row(1, { values: { n: 10, s: "x" } }), row(2, { values: { n: 9, s: "y" } }), row(3)];
  assert.deepEqual(ids(sortRows(rows, { key: "p:n", desc: false }, { ...context, properties })), [2, 1, 3]);
  assert.deepEqual(ids(sortRows(rows, { key: "p:s", desc: false }, { ...context, properties, options })), [2, 1, 3]);
  assert.deepEqual(ids(sortRows(rows, { key: "p:borrado", desc: false }, context)), [1, 2, 3]);
});

test("buscar por nombre o por código", () => {
  const rows = [row(12, { name: "Validar firma" }), row(120), row(7, { name: "Correo CM-12" })];
  assert.deepEqual(ids(filterRows(rows, " FIRMA ", "CM")), [12]);
  assert.deepEqual(ids(filterRows(rows, "cm-12", "CM")), [12, 120, 7]);
  assert.equal(filterRows(rows, "  ", "CM"), rows);
});

test("el orden va y vuelve de la URL; lo que no existe es el orden de siempre", () => {
  for (const raw of ["due", "-due", "id", "-p:abc"]) assert.equal(formatSort(parseSort(raw)), raw);
  for (const raw of [null, "", "-id", "cualquiera", "-"]) assert.equal(formatSort(parseSort(raw)), null);
});

test("reloj compartido: todas las tarjetas de la pestaña vencen en el mismo momento", () => {
  const phase = 17_000;
  const due = [0, 1_000, 20_000, 37_999].map((now) => now + untilNextMinute(now, phase));
  assert.deepEqual(new Set(due), new Set([43_000]));
  assert.equal(untilNextMinute(43_000, phase), 60_000);
  assert.equal(untilNextMinute(42_999, phase), 60_001); // el reloj se adelantó 1 ms: no pide dos veces
});
