/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El idioma para fechas y números. Con `undefined`, el navegador usa el suyo: con el perfil en español y el navegador en
 * inglés salía "Thu, Nov 05, 11:59 PM". Manda el perfil (locale.ts lo deja en <html lang>). Si el navegador habla ese mismo
 * idioma, se usa su variante ("es-CO"), que trae el formato del país.
 */
export const matchLocale = (profile: string, browser: readonly string[]): string | undefined => {
  const base = (l: string) => l.toLowerCase().split("-")[0];
  return browser.find((l) => base(l) === base(profile)) ?? (profile || undefined);
};

export const pageLocale = (): string | undefined => (typeof document === "undefined" ? undefined : matchLocale(document.documentElement.lang, navigator.languages ?? []));

/** "sábado" → "Sábado": el español escribe los días en minúscula y acá abren el renglón. */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
