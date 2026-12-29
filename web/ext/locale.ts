/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Fechas en el idioma de la persona. Plane formatea con date-fns y nunca le dice el idioma: con el perfil en español
 * salía "Dec 29, 2026" y "less than a minute ago". El idioma se fija una vez para todo date-fns y cambia con el perfil.
 */
import { setDefaultOptions } from "date-fns";
import { enUS, es } from "date-fns/locale";
import { i18nInstance } from "./plane";

/** El español de date-fns empieza la semana el lunes. Acá se deja como estaba: cada persona lo elige en su perfil. */
const SPANISH = { ...es, options: { ...es.options, weekStartsOn: 0 as const } };

const apply = (language: string | undefined) => {
  if (!language) return;
  setDefaultOptions({ locale: language.startsWith("es") ? SPANISH : enUS });
  // El HTML nace con lang="en": sin esto, un lector de pantalla lee el español con pronunciación inglesa.
  if (typeof document !== "undefined") document.documentElement.lang = language;
};

export const registerLocale = () => {
  i18nInstance.on("languageChanged", apply);
  apply(i18nInstance.language);
};
