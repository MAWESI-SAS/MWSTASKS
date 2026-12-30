/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Los dos diseños viven en la misma versión y cada persona usa uno. El de siempre ("classic") es el de por defecto.
 * Se cambia con la dirección (?diseno=nuevo o ?diseno=anterior) o con el botón "Diseño anterior", y queda guardado en
 * ese navegador. Se lee UNA vez al arrancar, antes de dibujar: cambiar de diseño siempre recarga la página, así no
 * queda nada del otro. Con "classic" no se dibuja nada de ext/design ni se carga su código.
 */
export type Design = "classic" | "new";
type Box = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const PARAM = "diseno";
export const KEY = "mawesi_design";
/** Donde Plane recuerda si el menú lateral está cerrado. */
export const SIDEBAR = "app_sidebar_collapsed";
/** Cómo estaba ese menú antes del diseño nuevo, para devolverlo igual. */
export const SIDEBAR_BEFORE = "mawesi_design_sidebar_before";
const ASKED: Record<string, Design> = { nuevo: "new", anterior: "classic" };

/** Qué diseño toca, y deja el navegador listo para ese diseño. `asked`: el valor de ?diseno= (o null). */
export const settle = (asked: string | null, box: Box): Design => {
  const design = (asked && ASKED[asked]) || (box.getItem(KEY) === "new" ? "new" : "classic");
  const before = box.getItem(SIDEBAR_BEFORE);
  if (design === "new") {
    box.setItem(KEY, "new");
    // El nuevo arranca con el menú lateral cerrado. Después, cada persona lo deja como quiera.
    if (before === null) {
      box.setItem(SIDEBAR_BEFORE, box.getItem(SIDEBAR) ?? "");
      box.setItem(SIDEBAR, "true");
    }
  } else {
    box.removeItem(KEY);
    if (before !== null) {
      if (before) box.setItem(SIDEBAR, before);
      else box.removeItem(SIDEBAR);
      box.removeItem(SIDEBAR_BEFORE);
    }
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

const read = (): Design => {
  if (typeof window === "undefined") return "classic";
  const url = new URL(window.location.href);
  const asked = url.searchParams.get(PARAM);
  let design: Design = (asked && ASKED[asked]) || "classic";
  try {
    design = settle(asked, window.localStorage);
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

const FAILED = "mawesi_design_failed";

const go = (value: "nuevo" | "anterior") => {
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, value);
  window.location.replace(url);
};
export const goNew = () => go("nuevo");
/** `failed`: vuelve sola porque algo falló. La página de siempre lo avisa al abrir (ver takeFailure). */
export const goBack = (failed = false) => {
  try {
    if (failed) window.sessionStorage.setItem(FAILED, "1");
  } catch {
    // sin almacenamiento: vuelve igual, sin aviso
  }
  go("anterior");
};
/** ¿Se volvió por una falla? Se puede preguntar una sola vez. */
export const takeFailure = (): boolean => {
  try {
    const failed = window.sessionStorage.getItem(FAILED) !== null;
    if (failed) window.sessionStorage.removeItem(FAILED);
    return failed;
  } catch {
    return false;
  }
};
