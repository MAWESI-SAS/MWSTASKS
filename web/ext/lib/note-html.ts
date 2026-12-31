/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que la persona escribe en un campo de texto, como comentario de Plane: un párrafo por renglón.
 */
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const noteHtml = (note: string) =>
  note.trim().split(/\n+/).map((line) => `<p>${escapeHtml(line)}</p>`).join("");
