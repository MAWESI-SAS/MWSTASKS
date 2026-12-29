/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from "node:assert/strict";
import { test } from "node:test";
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
