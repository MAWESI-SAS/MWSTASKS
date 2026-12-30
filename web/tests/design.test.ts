/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { KEY, SIDEBAR, SIDEBAR_BEFORE, opposite, settle } from "../ext/design/mode.ts";
import { fold, spread, strokes } from "../ext/design/trip-path.ts";

const box = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    all: () => Object.fromEntries(data),
  };
};

test("sin pedir nada, el diseño de siempre y el navegador sin tocar", () => {
  for (const start of [{}, { [SIDEBAR]: "false" }, { [KEY]: "cualquiera" }]) {
    const b = box(start);
    assert.equal(settle(null, b), "classic");
    assert.equal(b.getItem(SIDEBAR), (start as Record<string, string>)[SIDEBAR] ?? null);
  }
  assert.equal(settle("otra-cosa", box()), "classic");
});

test("se pide una vez y queda guardado", () => {
  const b = box();
  assert.equal(settle("nuevo", b), "new");
  assert.equal(settle(null, b), "new");
});

test("al volver, el navegador queda igual que antes del diseño nuevo", () => {
  for (const start of [{}, { [SIDEBAR]: "false" }, { [SIDEBAR]: "true" }] as Record<string, string>[]) {
    const b = box(start);
    settle("nuevo", b);
    assert.equal(b.getItem(SIDEBAR), "true");
    b.setItem(SIDEBAR, "false"); // la persona abre el menú en el diseño nuevo
    settle(null, b);
    assert.equal(b.getItem(SIDEBAR), "false"); // y ahí se respeta
    assert.equal(settle("anterior", b), "classic");
    assert.deepEqual(b.all(), start);
  }
  assert.equal(box().getItem(SIDEBAR_BEFORE), null);
});

test("los tramos llenan el ancho, ninguno baja del mínimo y el más largo es el más ancho", () => {
  const w = spread([5, 6000, 60], 900, 150);
  assert.equal(Math.round(w.reduce((a, b) => a + b, 0)), 900);
  assert.ok(w.every((x) => x >= 150) && w[1] > w[2] && w[2] > w[0]);
  assert.equal(Math.round(spread([1, 1, 1, 1], 200, 150).reduce((a, b) => a + b, 0)), 200); // no entra: se reparte
  assert.deepEqual(spread([], 900, 150), []);
});

test("un trazo por tramo, y donde cambia el nivel los dos se tocan", () => {
  const [a, b, c] = strokes([{ from: 0, to: 200, level: 20 }, { from: 200, to: 400, level: 80 }, { from: 400, to: 600, level: 80 }]);
  assert.ok(a.startsWith("M0 20") && a.endsWith("200 50"));
  assert.ok(b.startsWith("M200 50") && b.endsWith("L400 80"));
  assert.equal(c, "M400 80L600 80");
  assert.ok([a, b, c].every((d) => !d.includes("NaN")));
});

test("con muchos tramos quedan el primero y los últimos", () => {
  assert.deepEqual(fold([1, 2, 3, 4, 5], 4), { items: [1, 2, 3, 4, 5], hidden: 0 });
  assert.deepEqual(fold([1, 2, 3, 4, 5, 6, 7], 4), { items: [1, 5, 6, 7], hidden: 3 });
});

test("ninguna regla de design.css vale con el diseño de siempre", () => {
  const css = readFileSync(new URL("../ext/design/design.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let outside = "";
  for (const c of css) {
    if (c === "}") depth--;
    if (depth === 0) outside += c;
    if (c === "{") depth++;
  }
  assert.equal(depth, 0);
  assert.equal(outside.replace(/\s+/g, " ").trim(), ':root[data-mawesi-design="new"] {}');
});

test("el tema contrario conserva el contraste", () => {
  for (const [a, b] of [["light", "dark"], ["light-contrast", "dark-contrast"]]) {
    assert.equal(opposite(a), b);
    assert.equal(opposite(b), a);
  }
});
