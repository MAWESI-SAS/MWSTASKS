/** Las frases del historial y de los avisos, que Plane arma en inglés. Corre con `node --test web/tests/*.test.ts`. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { notice, phrase, priority } from "../ext/lib/activity-phrases.ts";

test("traduce el pedazo y deja los espacios de los bordes", () => {
  assert.equal(phrase("set the state to "), "cambió el estado a ");
  assert.equal(phrase(" created the work item."), " creó la tarea.");
  assert.equal(phrase(" from "), " de ");
  assert.equal(phrase("archived the work item"), "archivó la tarea");
});

test("lo que no conoce queda igual, también los nombres que JavaScript ya usa", () => {
  for (const text of ["Diseño del tablero", "", " ", ".", "constructor", "toString"]) assert.equal(phrase(text), text);
  assert.equal(notice("constructor toString"), "constructor toString");
  assert.equal(priority("constructor"), "constructor");
});

test("los avisos juntan el verbo y el campo", () => {
  assert.equal(notice("updated state"), "cambió el estado");
  assert.equal(notice("created link"), "agregó un enlace");
  assert.equal(notice("updated estimate point"), "cambió la estimación");
  assert.equal(notice("set due date"), "cambió la fecha límite al");
  assert.equal(notice("updated something new"), "updated something new");
});

test("la prioridad, con o sin mayúscula", () => {
  assert.equal(priority("high"), "Alta");
  assert.equal(priority("None"), "Ninguna");
});
