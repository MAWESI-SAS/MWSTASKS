/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { lineOf } from "../ext/detail/agent-line.ts";
import type { TAgentStatus } from "../ext/detail/agent-line.ts";
import { imagesFirst, isImage } from "../ext/detail/attachments.ts";

const file = (name: string, type?: string) => ({ attributes: { name, type } });

test("miniatura solo para lo que el navegador dibuja: por tipo o, si falta, por el nombre", () => {
  assert.equal(isImage(file("captura.PNG")), true);
  assert.equal(isImage(file("sin-extension", "image/jpeg")), true);
  for (const f of [file("plano.svg", "image/svg+xml"), file("foto.heic", "image/heic"), file("acta.pdf", "application/pdf"), file("png")]) assert.equal(isImage(f), false);
  assert.equal(isImage(undefined), false);
});

test("primero las imágenes; dentro de cada grupo, el orden en que vinieron", () => {
  const files: Record<string, ReturnType<typeof file>> = { a: file("a.pdf"), b: file("b.png"), c: file("c.docx"), d: file("d.jpg") };
  assert.deepEqual(imagesFirst(["a", "b", "c", "d", "falta"], (id) => files[id]), ["b", "d", "a", "c", "falta"]);
  const sinImagenes = ["a", "c"];
  assert.equal(imagesFirst(sinImagenes, (id) => files[id]), sinImagenes);
});

test("la franja: una frase por situación, y distinta si espera a quien mira", () => {
  const base: TAgentStatus = { state: "waiting", agent: "bot", since: "2027-01-04T13:00:00Z", last_at: "2027-01-04T15:00:00Z", people: [], asked: false, returned: false };
  const read = (s: Partial<TAgentStatus>) => lineOf({ ...base, ...s }, "yo");
  assert.deepEqual(read({ people: ["yo", "ana"] }), { label: "agent.waiting_me", text: "agent.review_me", mine: true, at: base.since });
  assert.deepEqual(read({ people: ["ana"], asked: true }), { label: "agent.waiting", text: "agent.ask_people", mine: false, at: base.since });
  assert.deepEqual(read({}), { label: "agent.waiting", text: "agent.review_anyone", mine: false, at: base.since });
  assert.equal(lineOf({ ...base, people: ["ana"] }, undefined).mine, false); // la persona todavía no cargó
  assert.deepEqual(read({ state: "idle" }), { label: "agent.idle", text: "agent.idle_text", mine: false, at: null });
  assert.equal(read({ state: "idle", returned: true }).text, "agent.returned_text");
  assert.equal(read({ state: "working" }).at, base.last_at);
  assert.equal(read({ state: "delivered" }).label, "agent.delivered");
});
