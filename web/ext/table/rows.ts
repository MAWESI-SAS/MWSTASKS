/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Buscar y ordenar las filas de la Tabla, y el texto de un campo propio (celda, orden y CSV usan el mismo).
 */
import type { TPropValue, TTableProperty, TTableRow } from "./service";

export type SortKey = "id" | "name" | "state" | "priority" | "due" | "hours" | `p:${string}`;
export type TSort = { key: SortKey; desc: boolean };
export type TOption = { name: string; color: string };

export const DEFAULT_SORT: TSort = { key: "id", desc: true };
const PRIORITY_ORDER: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

/** El orden en la URL: `due` ascendente, `-due` descendente. */
export const parseSort = (raw: string | null): TSort => {
  const key = (raw ?? "").replace(/^-/, "");
  const known = ["id", "name", "state", "priority", "due", "hours"].includes(key) || key.startsWith("p:");
  return known ? { key: key as SortKey, desc: raw!.startsWith("-") } : DEFAULT_SORT;
};
export const formatSort = ({ key, desc }: TSort) => (key === DEFAULT_SORT.key && desc === DEFAULT_SORT.desc ? null : `${desc ? "-" : ""}${key}`);

export const cellText = (
  p: Pick<TTableProperty, "type">,
  v: TPropValue | undefined,
  options: Map<string, TOption>,
  userName: (id: string) => string
): string => {
  if (v === null || v === undefined) return "";
  if (p.type === "select") return options.get(String(v))?.name ?? "";
  if (p.type === "multi_select") return (v as string[]).map((id) => options.get(id)?.name ?? "").filter(Boolean).join(", ");
  if (p.type === "member") return userName(String(v));
  if (p.type === "checkbox") return v ? "✓" : "";
  return String(v);
};

type TContext = {
  properties: TTableProperty[];
  states: Record<string, { order: number }>;
  options: Map<string, TOption>;
  userName: (id: string) => string;
};

/** Por qué se ordena una fila. "" es vacío. Los estados van en el orden del flujo, no por letra. */
const sortValue = (key: SortKey, { properties, states, options, userName }: TContext): ((r: TTableRow) => string | number) => {
  switch (key) {
    case "id":
      return (r) => r.sequence_id;
    case "name":
      return (r) => r.name.toLowerCase();
    case "state":
      return (r) => (r.state_id ? (states[r.state_id]?.order ?? "") : "");
    case "priority":
      return (r) => PRIORITY_ORDER[r.priority] ?? "";
    case "due":
      return (r) => r.target_date ?? "";
    case "hours":
      return (r) => r.minutes;
    default: {
      const p = properties.find((x) => `p:${x.id}` === key);
      if (!p) return () => "";
      return (r) => {
        const v = r.values[p.id];
        return p.type === "number" && typeof v === "number" ? v : cellText(p, v, options, userName).toLowerCase();
      };
    }
  }
};

const collator = new Intl.Collator();

/** Copia ordenada. Los vacíos van siempre al final; con el mismo valor se respeta el orden en que venían. */
export const sortRows = (rows: TTableRow[], sort: TSort, context: TContext): TTableRow[] => {
  const value = sortValue(sort.key, context);
  const sign = sort.desc ? -1 : 1;
  return rows
    .map((row) => ({ row, v: value(row) }))
    .sort((a, b) => {
      if (a.v === "" || b.v === "") return (a.v === "" ? 1 : 0) - (b.v === "" ? 1 : 0);
      return sign * (typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : collator.compare(String(a.v), String(b.v)));
    })
    .map((x) => x.row);
};

/** Por nombre o por código (`CM-12`). El servidor busca igual cuando no entran todas (`views/table.py`). */
export const filterRows = (rows: TTableRow[], query: string, identifier: string): TTableRow[] => {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((r) => r.name.toLowerCase().includes(q) || `${identifier}-${r.sequence_id}`.toLowerCase().includes(q));
};
