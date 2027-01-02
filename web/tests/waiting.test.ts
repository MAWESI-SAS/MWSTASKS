/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { noteHtml } from "../ext/lib/note-html.ts";
import { isPdf } from "../ext/detail/attachments.ts";
import { ago, arrange, inOrder, keyOf, keyReader, nextOf } from "../ext/waiting/logic.ts";
import type { TGroup } from "../ext/waiting/logic.ts";

const item = (group: TGroup, id: string, old = false) => ({ group, id, old });
const all = [item("due", "a"), item("review", "b", true), item("ask", "a"), item("free", "c"), item("review", "d")];
const keys = (list: Array<{ group: TGroup; id: string; old: boolean }>) => list.map(keyOf);

test("lo mío y lo que no tiene dueño van aparte, en el orden de los grupos y con lo viejo al final", () => {
  assert.deepEqual(keys(inOrder(all, "mine")), ["ask:a", "review:d", "due:a", "review:b"]);
  assert.deepEqual(keys(inOrder(all, "free")), ["free:c"]);
  assert.deepEqual(arrange(all, "mine").groups.map((g) => [g.group, g.list.length]), [["ask", 1], ["review", 1], ["due", 1]]);
  assert.deepEqual(keys(arrange(all, "mine").old), ["review:b"]);
});

test("qué queda abierto al resolver lo que se leía", () => {
  const before = inOrder(all, "mine");
  const without = (key: string) => before.filter((i) => keyOf(i) !== key);
  const next = (gone: string, after = without(gone)) => nextOf(before, after, gone);
  assert.equal(keyOf(next("ask:a")!), "review:d"); // lo que ocupa su lugar
  assert.equal(keyOf(next("due:a")!), "review:d"); // era lo último: lo que quedó al final, no lo viejo
  assert.equal(keyOf(next("ask:a", [item("due", "a"), item("review", "b", true)])!), "due:a"); // y la siguiente también se fue
  assert.equal(next("ask:a", [item("review", "b", true)]), undefined);
  assert.equal(keyOf(nextOf([], before, "")!), "ask:a"); // al entrar, la primera
  assert.equal(nextOf([], [], ""), undefined);
});

test("cuándo fue, por día del calendario y en el idioma de la persona", () => {
  const now = new Date(2026, 2, 10, 0, 30);
  const at = (...d: [number, number, number, number]) => ago(new Date(...d).toISOString(), "es", now);
  assert.match(at(2026, 2, 10, 0), /^hoy, 0?0:00/);
  assert.equal(at(2026, 2, 9, 23), "ayer"); // hace hora y media, pero fue ayer
  assert.equal(at(2026, 2, 7, 12), "hace 3 días");
  assert.equal(ago(new Date(2026, 2, 9).toISOString(), "en", now), "yesterday");
});

test("A aprueba y D devuelve, pero solo sueltas", () => {
  const read = keyReader();
  const press = (key: string, at: number, more = {}) => read({ key, timeStamp: at, repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
  assert.equal(press("a", 0), "approve");
  assert.equal(press("a", 400), null); // dos veces seguidas no aprueba la siguiente
  assert.equal(press("D", 2000), "back"); // con las mayúsculas puestas
  assert.equal(press("g", 4000), null);
  assert.equal(press("a", 4600), null); // "g" "a" es un atajo de Plane
  assert.equal(press("a", 6000, { repeat: true }), null);
  assert.equal(press("a", 8000, { ctrlKey: true }), null);
  assert.equal(press("Shift", 9500), null); // una tecla que no escribe no cuenta
  assert.equal(press("a", 9900), "approve");
});

test("qué archivo es un PDF", () => {
  const file = (name: string, type?: string) => ({ attributes: { name, type } });
  assert.ok(isPdf(file("Prueba.PDF")) && isPdf(file("sin extensión", "application/pdf")));
  assert.ok(!isPdf(file("pdf.html", "text/html")));
});

test("lo que se escribe llega como texto, un párrafo por renglón", () => {
  assert.equal(noteHtml(' Falta esto:\n\n<img src=x> & "eso" '), "<p>Falta esto:</p><p>&lt;img src=x&gt; &amp; &quot;eso&quot;</p>");
});

test("la pantalla se ve igual con los dos diseños", () => {
  for (const file of ["waiting/waiting.css", "ui/face.css", "detail/agent-strip.css"]) {
    const css = readFileSync(new URL(`../ext/${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!css.includes("data-mawesi-design") && !css.includes(":has("), file);
  }
});
