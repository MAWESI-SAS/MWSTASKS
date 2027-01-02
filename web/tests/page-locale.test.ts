/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { capital, matchLocale } from "../ext/lib/page-locale.ts";

test("manda el idioma del perfil, con la variante del navegador si habla el mismo", () => {
  assert.equal(matchLocale("es", ["en-US", "en"]), "es"); // era el defecto: fechas en inglés
  assert.equal(matchLocale("es", ["en-US", "es-CO"]), "es-CO");
  assert.equal(matchLocale("en", ["es-CO"]), "en");
  assert.equal(matchLocale("pt-BR", ["pt-PT"]), "pt-PT");
  assert.equal(matchLocale("", ["en-US"]), undefined); // sin idioma puesto, el del navegador
});

test("el día de la semana abre el renglón en mayúscula", () => {
  assert.equal(capital("sábado"), "Sábado");
  assert.equal(capital(""), "");
});
