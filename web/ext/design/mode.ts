/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Los dos diseños viven en la misma versión y cada persona usa uno. El nuevo ("new") es el de por defecto.
 * Se cambia con los botones "Diseño anterior" y "Diseño nuevo" o con la dirección (?diseno=anterior o ?diseno=nuevo), y
 * queda guardado en ese navegador. Solo se guarda lo que la persona elige: sin elección, manda DEFAULT. Se lee UNA vez al
 * arrancar, antes de dibujar: cambiar de diseño siempre recarga la página, así no queda nada del otro. Con "classic" no se
 * dibuja nada de ext/design ni se carga su código.
 */
export type Design = "classic" | "new";
type Box = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const PARAM = "diseno";
export const KEY = "mawesi_design";
export const DEFAULT: Design = "new";
/** Donde Plane recuerda si el menú lateral está cerrado. */
export const SIDEBAR = "app_sidebar_collapsed";
/** Cómo estaba ese menú antes del diseño nuevo, para devolverlo igual. */
export const SIDEBAR_BEFORE = "mawesi_design_sidebar_before";
const ASKED: Record<string, Design> = { nuevo: "new", anterior: "classic" };

const chosen = (asked: string | null): Design | undefined => (asked ? ASKED[asked] : undefined);

/** Qué diseño toca, y deja el navegador listo para ese diseño. `asked`: el valor de ?diseno= (o null). `failed`: el nuevo
 * falló en esta pestaña; usa el de siempre sin cambiar lo que la persona eligió. */
export const settle = (asked: string | null, box: Box, failed = false): Design => {
  const choice = chosen(asked);
  if (choice) box.setItem(KEY, choice);
  const saved = box.getItem(KEY);
  const design = failed && !choice ? "classic" : saved === "new" || saved === "classic" ? saved : DEFAULT;
  const before = box.getItem(SIDEBAR_BEFORE);
  if (design === "new") {
    // El nuevo arranca con el menú lateral cerrado. Después, cada persona lo deja como quiera.
    if (before === null) {
      box.setItem(SIDEBAR_BEFORE, box.getItem(SIDEBAR) ?? "");
      box.setItem(SIDEBAR, "true");
    }
  } else if (before !== null) {
    if (before) box.setItem(SIDEBAR, before);
    else box.removeItem(SIDEBAR);
    box.removeItem(SIDEBAR_BEFORE);
  }
  return design;
};

/** Todas las reglas de design.css cuelgan de este atributo: sin él, la página es la de siempre. Se pone antes de dibujar y
 * se cuida mientras la página vive, porque React puede rearmar <html> al arrancar y perderlo. */
const paint = () => {
  const mark = () => {
    const root = document.documentElement;
    if (!root) return;
    if (root.dataset.mawesiDesign !== "new") root.dataset.mawesiDesign = "new";
    watch.observe(root, { attributes: true, attributeFilter: ["data-mawesi-design"] });
  };
  const watch = new MutationObserver(mark);
  watch.observe(document, { childList: true });
  mark();
};

/** En sessionStorage: el diseño nuevo falló en esta pestaña. "1": falta avisarlo; "0": ya se avisó. */
const FAILED = "mawesi_design_failed";
const failedHere = (): boolean => {
  try {
    return window.sessionStorage.getItem(FAILED) !== null;
  } catch {
    return false;
  }
};

const read = (): Design => {
  if (typeof window === "undefined") return "classic";
  const url = new URL(window.location.href);
  const asked = url.searchParams.get(PARAM);
  let design: Design = chosen(asked) ?? DEFAULT;
  try {
    if (chosen(asked)) window.sessionStorage.removeItem(FAILED); // la persona eligió: se olvida la falla
    design = settle(asked, window.localStorage, failedHere());
  } catch {
    // Sin almacenamiento (modo privado): el pedido de la dirección vale para esta carga.
  }
  if (asked !== null) {
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url);
  }
  if (design === "new") paint();
  return design;
};

export const DESIGN: Design = read();
export const isNew = DESIGN === "new";

/** El tema contrario, con el mismo contraste: light ↔ dark, light-contrast ↔ dark-contrast. */
export const opposite = (theme: string) => (theme.startsWith("dark") ? theme.replace("dark", "light") : theme.replace("light", "dark"));

const go = (value: "nuevo" | "anterior") => {
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, value);
  window.location.replace(url);
};
export const goNew = () => go("nuevo");
/** `failed`: vuelve sola porque algo falló. Vale para esta pestaña y la página de siempre lo avisa al abrir (ver
 * takeFailure): una falla de un momento, como una liberación a mitad de la carga, no deja a nadie en el diseño anterior. */
export const goBack = (failed = false) => {
  if (!failed) return go("anterior");
  try {
    window.sessionStorage.setItem(FAILED, "1");
  } catch {
    return go("anterior"); // sin almacenamiento: vuelve igual, sin aviso
  }
  window.location.reload();
};
/** ¿Se volvió por una falla y todavía no se avisó? Se puede preguntar una sola vez. */
export const takeFailure = (): boolean => {
  try {
    const pending = window.sessionStorage.getItem(FAILED) === "1";
    if (pending) window.sessionStorage.setItem(FAILED, "0");
    return pending;
  } catch {
    return false;
  }
};
