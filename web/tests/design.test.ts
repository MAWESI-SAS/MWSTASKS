/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { choose, lay, levelOf, order, points, stays } from "../ext/design/home-lines.ts";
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

test("sin elegir nada, el diseño nuevo, y no queda guardado como elección", () => {
  for (const start of [{}, { [SIDEBAR]: "false" }, { [KEY]: "cualquiera" }] as Record<string, string>[]) {
    const b = box(start);
    assert.equal(settle(null, b), "new");
    assert.equal(b.getItem(KEY), start[KEY] ?? null);
    assert.equal(b.getItem(SIDEBAR), "true");
  }
  assert.equal(settle("otra-cosa", box()), "new");
});

test("lo que la persona elige queda guardado", () => {
  const b = box();
  assert.equal(settle("anterior", b), "classic");
  assert.equal(settle(null, b), "classic");
  assert.equal(settle("nuevo", b), "new");
  assert.equal(settle(null, b), "new");
});

test("si el nuevo falla en una pestaña, usa el de siempre ahí y no cambia la elección", () => {
  for (const start of [{}, { [KEY]: "new" }] as Record<string, string>[]) {
    const b = box(start);
    assert.equal(settle(null, b, true), "classic");
    assert.deepEqual(b.all(), start);
    assert.equal(settle(null, b), "new");
    assert.equal(settle("nuevo", b, true), "new");
  }
});

test("al volver, el menú lateral queda igual que antes del diseño nuevo", () => {
  for (const start of [{}, { [SIDEBAR]: "false" }, { [SIDEBAR]: "true" }] as Record<string, string>[]) {
    const b = box(start);
    settle(null, b);
    assert.equal(b.getItem(SIDEBAR), "true");
    b.setItem(SIDEBAR, "false"); // la persona abre el menú en el diseño nuevo
    settle(null, b);
    assert.equal(b.getItem(SIDEBAR), "false"); // y ahí se respeta
    assert.equal(settle("anterior", b), "classic");
    assert.deepEqual(b.all(), { ...start, [KEY]: "classic" });
  }
  assert.equal(box().getItem(SIDEBAR_BEFORE), null);
});

test("donde se ven menos días, el lugar de las que se cerraron antes lo toman las siguientes", () => {
  const task = (id: string, ...path: (string | null)[]) => ({ id, path });
  const old = task("vieja", "ana", "ana", null, null);
  const tasks = [old, task("abierta", null, "ana", "ana", "ana")];
  const more = [task("b", null, null, "bot", "bot"), task("c", null, null, null, "bot")];
  const ids = (skip: number, rest = more) => choose(tasks, rest, skip).map((t) => t.id);
  assert.deepEqual(ids(0), ["vieja", "abierta"]); // con todos los días, las que eligió el servidor
  assert.deepEqual(ids(2), ["abierta", "b"]); // con menos, las mismas en cantidad
  assert.deepEqual(ids(2, []), ["abierta"]);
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

test("`:has()` solo en elementos chicos: en un contenedor que Plane llena, cada cosa que agrega recalcula la página entera", () => {
  const css = readFileSync(new URL("../ext/design/design.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const used = [...css.matchAll(/([^\s{};,>+~]+):has\([^{]*/g)].map((m) => m[0].trim());
  assert.ok(used.length > 0);
  for (const rule of used) assert.match(rule, /^(main:has\(> \.mw-head\)$|\.mw-band:has\(|label:has\()/, rule);
});

test("el tema contrario conserva el contraste", () => {
  for (const [a, b] of [["light", "dark"], ["light-contrast", "dark-contrast"]]) {
    assert.equal(opposite(a), b);
    assert.equal(opposite(b), a);
  }
});

test("Inicio: una estadía por cada vez que la tarea cambia de fila", () => {
  const run = (path: (string | null)[]) => stays(path, 0).map((s) => `${s.who}${s.from}-${s.to}${s.rest ? "*" : ""}`);
  assert.deepEqual(run([null, "ana", "ana", "bot", "ana"]), ["ana1-2", "bot3-3", "ana4-4"]);
  assert.deepEqual(run(["ana", "bot", null, null]), ["ana0-0", "bot1-1", "bot2-3*"]); // cerrada: sigue punteada hasta su nombre
  assert.deepEqual(run([null, null]), []);
});

test("Inicio: quien mira queda entre las personas y los empleados AI", () => {
  assert.deepEqual(order(["bot", "yo", "ana", "bot", "beto"], "yo", (id) => id === "bot"), ["ana", "beto", "yo", "bot"]);
});

test("Inicio: dos tareas no comparten renglón el mismo día y cada línea es continua", () => {
  const paths = [["ana", "ana", "bot"], ["ana", "bot", "bot"], ["bot", "ana", null], ["ana", "ana", "ana"]];
  const all = paths.map(stays);
  const rows = lay(all, ["ana", "bot"], 3, 20, 10);
  for (const who of ["ana", "bot"])
    for (let day = 0; day < 3; day++) {
      const here = all.flat().filter((s) => s.who === who && s.from <= day && s.to >= day);
      assert.equal(new Set(here.map((s) => s.slot)).size, here.length, `${who} día ${day}`);
    }
  assert.equal(all[2][1].slot, all[2][2].slot); // el tramo punteado sigue en el mismo renglón
  assert.ok(rows[1].top >= rows[0].top + rows[0].height);
  const byWho = new Map(rows.map((r) => [r.who, r]));
  for (const line of all) {
    const at = points(line, byWho, 20, 100, 50);
    assert.ok(at.every((p, i) => p.to > p.from && (i === 0 || p.from === at[i - 1].to)));
    assert.equal(at[at.length - 1].to, 250);
    line.forEach((s, i) => assert.equal(at[i].level, levelOf(s, byWho.get(s.who)!, 20)));
  }
});
