/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { apiError } from "../ext/lib/api-error.ts";
import { parseDecimal } from "../ext/lib/number.ts";
import { createSaveQueue } from "../ext/lib/save-queue.ts";

const axiosError = (data: unknown) => ({ message: "Request failed with status code 400", response: { status: 400, data } });

test("el motivo del servidor, en todas las formas en que llega", () => {
  assert.equal(apiError(axiosError({ error: "Ya existe." }), "x"), "Ya existe.");
  assert.equal(apiError(axiosError({ errors: { "id-1": "No es un link." } }), "x"), "No es un link.");
  assert.equal(apiError(axiosError({ name: ["El nombre es obligatorio."] }), "x"), "El nombre es obligatorio.");
  assert.equal(apiError({ error: "Directo." }, "x"), "Directo.");
  for (const e of [axiosError("<html>502</html>"), axiosError(null), axiosError({}), new Error("Network Error"), undefined]) assert.equal(apiError(e, "x"), "x");
});

test("números: coma o punto decimal, y lo que no es un número no se guarda", () => {
  for (const [raw, n] of [["1,5", 1.5], ["1.5", 1.5], ["-2", -2], [" 8 ", 8], ["1.234,5", 1234.5], ["1,234.5", 1234.5], ["1.234.567", 1234567], ["0", 0], [",5", 0.5]] as const)
    assert.equal(parseDecimal(raw), n, raw);
  for (const raw of ["", "  ", "-", "abc", "1,5,2", "1e5", "Infinity", "NaN", "12h"]) assert.equal(parseDecimal(raw), null, raw);
});

test("guardar en orden: dos cambios rápidos quedan los dos y uno que falla no pisa al otro", async () => {
  const queue = createSaveQueue();
  const sent: string[] = [];
  const later = <T,>(ms: number, name: string, v: T, fail = false) => () =>
    new Promise<T>((ok, no) => (sent.push(name), setTimeout(() => (fail ? no(new Error(name)) : ok(v)), ms)));
  const [a, b] = await Promise.all([queue("campo", "0", later(20, "a", "A")), queue("campo", "A", later(1, "b", "AB"))]);
  assert.deepEqual(sent, ["a", "b"]); // el segundo espera al primero
  assert.deepEqual([a.ok, a.latest, b.ok, b.latest], [true, false, true, true]);
  // Falla el primero: no es el último, así que nadie vuelve atrás lo que se ve.
  const [c, d] = await Promise.all([queue("x", "0", later(5, "c", "C", true)), queue("x", "C", later(1, "d", "D"))]);
  assert.deepEqual([c.ok, c.latest, d.ok, d.latest], [false, false, true, true]);
  // Falla el último: se vuelve a lo último que sí quedó guardado.
  const [, f] = await Promise.all([queue("y", "0", later(5, "e", "E")), queue("y", "E", later(1, "f", "F", true))]);
  assert.deepEqual([f.ok, f.latest, f.saved], [false, true, "E"]);
  const g = await queue("z", "antes", later(1, "g", "G", true));
  assert.equal(g.saved, "antes");
});
