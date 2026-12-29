/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cell, reportToCSV } from "../ext/worklog/csv.ts";
import { needsReview, parseDuration } from "../ext/worklog/format.ts";

test("duraciones: las formas en que se escribe una hora y media", () => {
  for (const s of ["1h 30m", "1h30m", "1h30", "1h 30", "1:30", "90", "90m", "1.5", "1,5", "1.5h", "1,5h", "1,5 horas"]) assert.equal(parseDuration(s), 90, s);
  assert.equal(parseDuration("8"), 8); // sin unidad son minutos: el formulario muestra cómo se entendió
  assert.equal(parseDuration("8.0"), 480);
  assert.equal(parseDuration("8h"), 480);
  for (const s of ["", "h", "1h 75", "1,5m", "-2h", "abc"]) assert.equal(parseDuration(s), null, s);
});

test("CSV: un texto que empieza como fórmula sale como texto; los números no cambian", () => {
  assert.equal(cell("=1+1"), "'=1+1");
  assert.equal(cell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(cell("+cmd"), "'+cmd");
  assert.equal(cell("-revisar; urgente"), `"'-revisar; urgente"`);
  assert.equal(cell("\t=1"), "'\t=1");
  for (const v of ["-1,5", "+3", "-20.5", "2026-12-29", "Tarea = 1"]) assert.equal(cell(v), v);
  assert.equal(cell(-5), "-5");
  const row = { date: "2026-12-29", project_identifier: "CON", issue_sequence: 7, issue_name: "=HOY()", member_name: "ana", duration_minutes: 90, description: "" };
  assert.match(reportToCSV([row as never]), /CON-7;'=HOY\(\);ana;90;1,50;/);
});

test("un cronómetro de más de 10 h pide revisar", () => {
  const now = Date.parse("2026-12-28T13:00:00Z");
  assert.equal(needsReview("2026-12-28T04:00:00Z", now), false);
  assert.equal(needsReview("2026-12-28T02:59:00Z", now), true);
  assert.equal(needsReview("2026-12-25T21:00:00Z", now), true);
});
