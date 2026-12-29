/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Motivo que da el servidor cuando rechaza algo. El APIService de Plane rechaza con el error de axios, así que el cuerpo
 * está en `response.data`. Formas del cuerpo: {"error": "..."}, {"errors": {"<id>": "..."}} (valores de campos) y
 * {"<campo>": ["..."]} (validación de Django).
 */
export const apiError = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: unknown }; error?: string } | undefined;
  const data = e?.response ? e.response.data : e?.error ? { error: e.error } : undefined;
  if (!data || typeof data !== "object") return fallback;
  const { error, errors, ...fields } = data as Record<string, unknown>;
  const found = [error, ...Object.values((errors as object) ?? {}), ...Object.values(fields).map((v) => (Array.isArray(v) ? v[0] : undefined))];
  return found.find((m): m is string => typeof m === "string" && !!m) ?? fallback;
};
