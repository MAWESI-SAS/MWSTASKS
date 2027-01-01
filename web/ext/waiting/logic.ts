/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Cuentas de "Te toca" que no dependen de la pantalla. Qué entra en la lista lo decide el servidor
 * (backend/plane_mawesi/waiting.py).
 */
export type TGroup = "ask" | "review" | "due" | "free";
export type TTab = "mine" | "free";
type TBase = { group: TGroup; id: string; old: boolean };

export const GROUPS: TGroup[] = ["ask", "review", "due", "free"];
/** Una tarea puede esperar por dos cosas: la clave lleva las dos partes. */
export const keyOf = (i: TBase) => `${i.group}:${i.id}`;
export const tabOf = (group: TGroup): TTab => (group === "free" ? "free" : "mine");

/** Lo de una pestaña: los grupos con lo reciente y, aparte, lo viejo. */
export const arrange = <T extends TBase>(items: T[], tab: TTab) => {
  const here = items.filter((i) => tabOf(i.group) === tab);
  return {
    groups: GROUPS.map((group) => ({ group, list: here.filter((i) => i.group === group && !i.old) })).filter((g) => g.list.length),
    old: here.filter((i) => i.old),
  };
};

/** Lo que se ve, en el orden en que se ve. */
export const inOrder = <T extends TBase>(items: T[], tab: TTab): T[] => {
  const { groups, old } = arrange(items, tab);
  return [...groups.flatMap((g) => g.list), ...old];
};

/**
 * Qué queda abierto cuando lo elegido (`gone`) ya no está: lo que ocupa su lugar en la lista o, si era lo último, lo que
 * quedó al final. Sin nada elegido, lo primero. Lo viejo no se abre solo.
 */
export const nextOf = <T extends TBase>(before: T[], after: T[], gone: string): T | undefined => {
  const recent = after.filter((i) => !i.old);
  const at = before.findIndex((i) => keyOf(i) === gone);
  if (at < 0) return recent[0];
  const later = new Set(before.slice(at + 1).map(keyOf));
  return recent.find((i) => later.has(keyOf(i))) ?? recent[recent.length - 1];
};

const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** "hoy, 9:12", "ayer", "hace 3 días", en el idioma de la persona. */
export const ago = (iso: string, locale: string, now = new Date()) => {
  const at = new Date(iso);
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000);
  const day = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
  return days === 0 ? `${day}, ${at.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}` : day;
};

type TKey = Pick<KeyboardEvent, "key" | "repeat" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "timeStamp">;
/** Lo que Plane espera la segunda tecla de sus atajos: "g" y después "a" lleva a otra pantalla, no aprueba. */
const SEQUENCE_MS = 1000;

/**
 * Qué decide una tecla: A aprueba, D devuelve. Solo suelta y sola: ni con Ctrl, ni mantenida, ni justo después de otra
 * letra. Así tampoco se aprueban dos seguidas por apretarla dos veces. Hay que pasarle todas las teclas.
 */
export const keyReader = () => {
  let last = -Infinity;
  return (e: TKey): "approve" | "back" | null => {
    if (e.key.length !== 1) return null;
    const alone = !e.repeat && e.timeStamp - last > SEQUENCE_MS;
    last = e.timeStamp;
    if (!alone || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null;
    return { a: "approve" as const, d: "back" as const }[e.key.toLowerCase()] ?? null;
  };
};
