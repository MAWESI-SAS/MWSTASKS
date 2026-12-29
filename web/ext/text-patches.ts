/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Reemplazos de texto que hace el plugin al compilar (sin editar archivos de Plane): textos de marca y, al final, unos
 * pocos ajustes de diseño que Plane deja fijos en el código (anchos, valores por defecto).
 * `file`: final de la ruta del módulo. Cada reemplazo debe encontrarse al menos una vez: si Plane cambia el texto,
 * el build FALLA (la actualización avisa). Solo textos visibles: no se tocan avisos de copyright ni licencias.
 */
import { APP_TITLE, PRODUCT_LOCKUP, PRODUCT_NAME } from "./brand/brand";

type Rule = [from: string | RegExp, to: string];
export type TextPatch = { file: string; rules: Rule[] };

/** "Plane" como palabra suelta (no PlaneLogo, no plane.so, no @plane/...). */
const WORD = /(?<![\w.@/-])Plane(?![\w-])/g;

const IMPORT_TPLANE: Rule = ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { tPlane } from "@mawesi/plane-texts";'];

export const TEXT_PATCHES: TextPatch[] = [
  {
    file: "apps/web/app/root.tsx",
    rules: [
      ['"Plane | Simple, extensible, open-source project management tool."', JSON.stringify(APP_TITLE)],
      ['<meta name="application-name" content="Plane" />', `<meta name="application-name" content="${PRODUCT_NAME}" />`],
      [/"Plane - Modern project management"/g, JSON.stringify(PRODUCT_LOCKUP)],
      ['{ name: "twitter:site", content: "@planepowers" },', ""],
      // Si React vuelve a dibujar el documento, no pisa el idioma que ya puso locale.ts.
      ['<html lang="en"', '<html lang={(typeof document !== "undefined" && document.documentElement.lang) || "en"}'],
    ],
  },
  {
    file: "packages/constants/dist/index.mjs",
    rules: [[/"Plane \| Simple, extensible, open-source project management tool\."/g, JSON.stringify(APP_TITLE)]],
  },
  // Las dos usan además tPlane() para sus textos fijos en inglés (ver plane-texts.ts).
  {
    file: "apps/web/components/account/auth-forms/auth-header.tsx",
    rules: [[WORD, PRODUCT_NAME], IMPORT_TPLANE, ["{props.header}", "{tPlane(props.header)}"], ["{props.subHeader}", "{tPlane(props.subHeader)}"]],
  },
  {
    file: "apps/web/components/auth-screens/header.tsx",
    rules: [
      ['" - Plane"', `" - ${PRODUCT_NAME}"`],
      IMPORT_TPLANE,
      ["t(authContentMap[type].pageTitle)", "tPlane(authContentMap[type].pageTitle)"],
      ["t(authContentMap[type].linkText)", "tPlane(authContentMap[type].linkText)"],
    ],
  },
  {
    file: "apps/web/components/account/terms-and-conditions.tsx",
    rules: [
      ['import Link from "next/link";', 'import Link from "next/link";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ["{`${MESSAGES[authType]}, you understand and agree to \\n our `}", '{tPlane(MESSAGES[authType]) + tPlane(", you understand and agree to \\n our ")}'],
      [">Terms of Service</LegalLink> and{\" \"}", '>{tPlane("Terms of Service")}</LegalLink>{tPlane(" and ")}'],
      [">Privacy Policy<", '>{tPlane("Privacy Policy")}<'],
    ],
  },
  { file: "packages/blocks/dist/auth/index.js", rules: [['import { jsx,', 'import { tPlane } from "@mawesi/plane-texts";\nimport { jsx,'], ['children: "or"', 'children: tPlane("or")']] },
  { file: "apps/web/app/(all)/sign-up/layout.tsx", rules: [["Sign up - Plane", `Sign up - ${PRODUCT_NAME}`]] },
  { file: "apps/web/app/(all)/accounts/forgot-password/layout.tsx", rules: [["- Plane", `- ${PRODUCT_NAME}`]] },
  { file: "apps/web/app/(all)/accounts/set-password/layout.tsx", rules: [["- Plane", `- ${PRODUCT_NAME}`]] },
  { file: "apps/web/app/(all)/accounts/reset-password/layout.tsx", rules: [["- Plane", `- ${PRODUCT_NAME}`]] },
  { file: "apps/web/components/onboarding/steps/role/root.tsx", rules: [[WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/onboarding/steps/profile/root.tsx", rules: [[WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/onboarding/steps/usecase/root.tsx", rules: [[WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/onboarding/steps/team/root.tsx", rules: [["Work in plane", `Work in ${PRODUCT_NAME}`], [WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/onboarding/tour/root.tsx", rules: [[WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/onboarding/tour/sidebar.tsx", rules: [[WORD, PRODUCT_NAME]] },
  { file: "apps/web/components/instance/not-ready-view.tsx", rules: [["Welcome to Plane", `Bienvenido a ${PRODUCT_NAME}`]] },
  // Actor de sistema en el historial ("Plane creó…").
  // (onboarding/invite-members.tsx y common/activity/user.tsx también dicen "Plane", pero nadie los importa.)
  {
    file: "apps/web/components/issues/issue-detail/issue-activity/activity/actions/helpers/issue-creator.tsx",
    rules: [['|| "Plane"', `|| "${PRODUCT_NAME}"`]],
  },
  { file: "apps/web/components/issues/issue-detail/sidebar-sections.tsx", rules: [['? "Plane"', `? "${PRODUCT_NAME}"`], ['"MMM d, yyyy h:mma"', '"PPp"']] },

  // ---- Logo con imagen ----
  // El selector de proyecto de Plane toma `Logo` de un archivo interno de su paquete: se le da el nuestro.
  {
    file: "packages/blocks/dist/property-select/index.js",
    rules: [
      [/import \{ \w+ as Logo \} from "\.\.\/logo-[^"]+";/, 'import { Logo } from "@mawesi/logo";'],
      ['DEFAULT_DATE_FORMAT_TOKEN = "MMM dd, yyyy"', 'DEFAULT_DATE_FORMAT_TOKEN = "PP"'], // ver "Idioma"
    ],
  },

  // ---- Idioma ----
  // Sin idioma guardado (login, primera visita) Plane abre en inglés: se usa el del navegador si es español.
  // Además se exporta la instancia, para que ext/ sepa el idioma fuera de React (ver plane.ts).
  {
    file: "packages/i18n/dist/index.js",
    rules: [
      ["localStorage.getItem(LANGUAGE_STORAGE_KEY) || FALLBACK_LANGUAGE :", 'localStorage.getItem(LANGUAGE_STORAGE_KEY) || (/^es\\b/i.test(navigator.language) ? "es" : FALLBACK_LANGUAGE) :'],
      ["export { FALLBACK_LANGUAGE,", "export { i18nInstance, FALLBACK_LANGUAGE,"],
    ],
  },
  // "MMM dd, yyyy" fija el orden inglés. "PP" es la fecha corta de cada idioma: "Dec 29, 2026" y "29 dic 2026".
  { file: "packages/utils/dist/index.js", rules: [[/"MMM dd, yyyy"/g, '"PP"']] },
  // Textos que Plane escribió en inglés sin pasar por sus traducciones.
  // En el celular, un segundo efecto volvía a guardar "abierto" con el valor viejo. Sobra: el estado ya vive en el store.
  { file: "apps/web/app/(all)/[workspaceSlug]/(projects)/_sidebar.tsx", rules: [["onCollapsedChange={toggleSidebar}", ""]] },
  // En el celular: Plane dibuja el menú dos veces (fijo y flotante) y cada copia hacía "alternar" al cargar, así que
  // una lo cerraba y la otra lo volvía a abrir (tapaba 250 de 390 px). "Cerrar" da lo mismo una vez que dos.
  {
    file: "apps/web/components/sidebar/sidebar-wrapper.tsx",
    rules: [["{title}</span>", '{title === "Projects" ? t("projects") : title}</span>'], [/toggleSidebar\(\);/g, "toggleSidebar(true);"]],
  },
  {
    file: "apps/web/components/settings/project/sidebar/header.tsx",
    rules: [['aria-label="Back to project"', 'aria-label={t("common.back")}'], [">Project settings<", '>{t("settings")}<']],
  },
  { file: "apps/web/components/settings/workspace/sidebar/header.tsx", rules: [[">Workspace settings<", '>{t("workspace_settings.label")}<']] },
  { file: "apps/web/components/settings/mobile/nav.tsx", rules: [['aria-label="Toggle settings menu"', 'aria-label={t("settings")}']] },

  // ---- Diseño ----
  // Tablero: columnas de 336px (en 1440px entraban 3 de 7). 280px y las vacías de 200px (siguen recibiendo tarjetas).
  {
    file: "apps/web/components/issues/issue-layouts/kanban/default.tsx",
    rules: [['"w-[336px]": groupByVisibilityToggle.showIssues,', '"w-[280px]": groupByVisibilityToggle.showIssues && !!issueLength, "w-[200px]": groupByVisibilityToggle.showIssues && !issueLength,']],
  },
  { file: "apps/web/components/issues/issue-layouts/kanban/swimlanes.tsx", rules: [[/w-\[336px\]/g, "w-[280px]"]] },
  // Panel de la lista cerrado por defecto (ocupaba un cuarto de la pantalla). Quien lo abre, lo encuentra abierto después.
  {
    file: "apps/web/app/(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(detail)/[moduleId]/page.tsx",
    rules: [['useLocalStorage("module_sidebar_collapsed", "false")', 'useLocalStorage("module_sidebar_collapsed", "true")']],
  },
  {
    file: "apps/web/app/(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(detail)/header.tsx",
    rules: [['useLocalStorage("module_sidebar_collapsed", "false")', 'useLocalStorage("module_sidebar_collapsed", "true")']],
  },
];

/** Traducciones (todas las lenguas): "Plane" suelto → MWSTASKS. Se exige al menos un reemplazo en en y es. */
export const LOCALE_FILE = /\/i18n\/(?:src\/)?locales\/([A-Za-z-]+)\/[^/]+\.json$/;
export const LOCALE_RULE: Rule = [WORD, PRODUCT_NAME];
