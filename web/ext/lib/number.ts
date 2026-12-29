/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Números escritos a mano. Las casillas son de texto con `inputMode="decimal"` y no `type="number"`: esas siguen el
 * idioma del navegador, y en Chrome en inglés "1,5" queda en "15".
 */

/** "1,5" y "1.5" → 1.5; "1.234,5" → 1234.5. Devuelve null si está vacío o no es un número: entonces no se guarda. */
export const parseDecimal = (raw: string): number | null => {
  let s = raw.trim();
  const decimal = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
  const thousands = decimal === "," ? "." : ",";
  // Un solo separador es el decimal. El de miles solo cuenta si agrupa de a tres.
  const grouped = new RegExp(`^-?\\d{1,3}(\\${thousands}\\d{3})+(\\${decimal}\\d+)?$`);
  if (grouped.test(s) && s.includes(decimal)) s = s.split(thousands).join("");
  else if (/^-?\d{1,3}([.,]\d{3}){2,}$/.test(s) && !(s.includes(",") && s.includes("."))) s = s.replace(/[.,]/g, "");
  s = s.replace(",", ".");
  return /^-?(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
};
