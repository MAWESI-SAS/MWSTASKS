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
  // Además (detalle de la tarea): sin el título "Propiedades", un solo grupo "Detalles" y la autoría en un renglón.
  {
    file: "apps/web/components/issues/issue-detail/sidebar-sections.tsx",
    rules: [
      ['? "Plane"', `? "${PRODUCT_NAME}"`],
      ['"MMM d, yyyy h:mma"', '"PPp"'],
      [/<div className="flex w-full items-center justify-between gap-2">\s*<h5[\s\S]*?<\/div>/, ""],
      [
        /<div className="w-full border-t border-subtle" \/>\s*<IssueDetailSidebarGroup label=\{t\("common\.project_structure"\)\}>([\s\S]*?)<\/IssueDetailSidebarGroup>/,
        '<div className="-mt-3 grid gap-x-6 gap-y-2 @lg:grid-cols-2">$1</div>',
      ],
      [
        /<div className=\{cn\("flex flex-col gap-1 py-6"[\s\S]*?\n        <\/div>/,
        '<p className="border-t border-subtle pt-4 text-caption-md-regular text-tertiary" data-mawesi="audit">{auditRows.map((row) => row.text).join(". ")}</p>',
      ],
    ],
  },
  // El grupo "Detalles", con el título como los demás bloques y en dos columnas donde entra (vista rápida). La medida es
  // la de la columna, no la de la pantalla.
  {
    file: "apps/web/components/issues/issue-detail/sidebar-group.tsx",
    rules: [
      ['className="flex flex-col gap-2"', 'className="grid gap-x-6 gap-y-2 @lg:grid-cols-2"'],
      ['className="flex flex-col gap-4"', 'className="flex flex-col gap-2"'],
      ["py-1 text-caption-md-semibold text-primary", "py-1 text-body-xs-medium text-primary"],
    ],
  },
  // Estado, prioridad, personas y fechas: en la vista rápida las fechas se cortaban ("28 dic…"). Letra de 13 px y sin el
  // lugar que Plane guarda para la flecha que solo se ve al pasar el mouse.
  {
    file: "apps/web/components/issues/issue-detail/detail-meta-row.tsx",
    rules: [
      ['variant="select-ghost-lg"', 'variant="select-ghost-md"'],
      ['className="flex w-full flex-wrap items-center gap-y-2 rounded-lg py-0.5 ', 'className="flex w-full flex-wrap items-center gap-y-2 rounded-lg py-0.5 [&_button_.ms-auto]:hidden '],
    ],
  },
  // "Cancelar suscripción" tapaba el código de la tarea en el celular.
  {
    file: "apps/web/components/issues/issue-detail/subscription.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ['t("common.actions.unsubscribe") : t("common.actions.subscribe")', 'tPlane("Unsubscribe") : tPlane("Subscribe")'],
    ],
  },
  {
    file: "apps/web/components/issues/issue-update-status.tsx",
    rules: [
      ['import type { TNameDescriptionLoader } from "@plane/types";', 'import type { TNameDescriptionLoader } from "@plane/types";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ['"Saving..." : "Saved"', 'tPlane("Saving...") : tPlane("Saved")'],
    ],
  },

  // ---- Logo con imagen ----
  // El selector de proyecto de Plane toma `Logo` de un archivo interno de su paquete: se le da el nuestro.
  {
    file: "packages/blocks/dist/property-select/index.js",
    rules: [
      [/import \{ \w+ as Logo \} from "\.\.\/logo-[^"]+";/, 'import { Logo } from "@mawesi/logo";'],
      ['DEFAULT_DATE_FORMAT_TOKEN = "MMM dd, yyyy"', 'DEFAULT_DATE_FORMAT_TOKEN = "PP"'], // ver "Idioma"
      // El calendario no mira el idioma de date-fns: hay que pasárselo (meses y días de la semana).
      ['import { format } from "date-fns";', 'import { format, getDefaultOptions } from "date-fns";'],
      ["jsx(Calendar, {", "jsx(Calendar, { locale: getDefaultOptions().locale,"],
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
  // Plane copia los nombres del menú dentro de un useMemo: los nuestros (ver nav.ts) quedaban en el idioma de la carga y no
  // cambiaban al llegar el del perfil. Con el idioma entre las dependencias, se copian otra vez.
  {
    file: "apps/web/components/workspace/sidebar/sidebar-menu-items.tsx",
    rules: [["const { t } = useTranslation();", "const { t, currentLocale } = useTranslation();"], ["[workspacePreferences]", "[workspacePreferences, currentLocale]"]],
  },
  {
    file: "apps/web/app/(all)/[workspaceSlug]/(projects)/extended-sidebar.tsx",
    rules: [
      ['import type { EUserWorkspaceRoles } from "@plane/types";', 'import type { EUserWorkspaceRoles } from "@plane/types";\nimport { useTranslation } from "@plane/i18n";'],
      ["const { workspaceSlug } = useParams();", "const { workspaceSlug } = useParams();\n  const { currentLocale } = useTranslation();"],
      ["[workspaceSlug, currentWorkspaceNavigationPreferences, allowPermissions]", "[workspaceSlug, currentWorkspaceNavigationPreferences, allowPermissions, currentLocale]"],
    ],
  },
  {
    file: "apps/web/components/navigation/customize-navigation-dialog.tsx",
    rules: [
      ["const { t } = useTranslation();", "const { t, currentLocale } = useTranslation();"],
      ["[workspaceSlug, allowPermissions, workspacePreferences]", "[workspaceSlug, allowPermissions, workspacePreferences, currentLocale]"],
    ],
  },
  // Los temas en Ctrl + K: Plane traduce el texto en inglés ("Dark") y no la clave, que sí tiene traducción.
  { file: "apps/web/components/power-k/ui/pages/preferences/themes-menu.tsx", rules: [["t(theme.i18n_label)", "t(theme.key)"]] },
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

  // ---- Detalle de la tarea ----
  // Lugar para la banda del diseño nuevo (design/plane-hooks.tsx). Con el diseño de siempre, TaskBand no dibuja nada.
  {
    file: "apps/web/components/issues/issue-detail/root.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { TaskBand } from "@mawesi/design";'],
      [
        '<div className="relative flex h-full w-full overflow-hidden">',
        '<div className="relative flex h-full w-full overflow-hidden" data-mawesi="task-layout">\n<TaskBand workspaceSlug={workspaceSlug} projectId={projectId} issueId={issueId} disabled={is_archived || !isEditable} />',
      ],
    ],
  },
  // El saludo de Plane en Inicio: el diseño nuevo tiene el suyo y esconde este (design.css).
  { file: "apps/web/components/home/user-greetings.tsx", rules: [['<div className="my-6 flex flex-col items-center">', '<div className="my-6 flex flex-col items-center" data-mawesi="home-greeting">']] },
  // La descripción entera: Plane la corta a 140 px. Los ciclos piden su propio alto y siguen igual.
  { file: "apps/web/components/issues/issue-detail/description-overflow.tsx", rules: [["maxHeight = 140", "maxHeight = Infinity"]] },
  // Comentarios primero, con cuántos hay. Quien ya eligió otra pestaña la conserva (Plane la guarda en el navegador).
  {
    file: "apps/web/components/issues/issue-detail/issue-activity/root.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { useCommentCount } from "@mawesi/detail";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ['DEFAULT_ACTIVITY_TAB: TActivityTabKey = "all"', 'DEFAULT_ACTIVITY_TAB: TActivityTabKey = "comment"'],
      [
        /\{ key: "all", label: t\("common\.all"\) \},\s*\{ key: "activity", label: t\("common\.activity"\) \},\s*\{ key: "comment", label: t\("common\.comments"\) \},/,
        '{ key: "comment", label: t("common.comments") + useCommentCount(issueId) }, { key: "activity", label: tPlane("Activity") }, { key: "all", label: t("common.all") },',
      ],
      ['<div className="py-8">', '<div className="scroll-mt-2 py-8" data-mawesi-section="activity">'],
    ],
  },
  // Adjuntos en grilla: primero las imágenes (miniaturas, ver overrides/issues/attachment-list-item.tsx).
  // Cada comentario carga su editor recién cuando está cerca de verse.
  {
    file: "apps/web/components/comments/card/display.tsx",
    rules: [['import { LiteTextEditor } from "@/components/editor/lite-text";', 'import { LazyText as LiteTextEditor } from "@mawesi/comment-text";']],
  },
  {
    file: "apps/web/components/issues/attachment/attachment-item-list.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { imagesFirst } from "@mawesi/detail";'],
      ["attachment: { getAttachmentsByIssueId },", "attachment: { getAttachmentsByIssueId, getAttachmentById },"],
      ["= getAttachmentsByIssueId(issueId);", "= imagesFirst(getAttachmentsByIssueId(issueId), getAttachmentById);"],
      ["className={`relative flex flex-col ${", "className={`relative grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 ${"],
    ],
  },
  // Los botones de la barra dicen qué hacen: Plane muestra relación, enlace y adjuntar solo con el ícono.
  {
    file: "apps/web/components/issues/issue-detail-widgets/action-buttons.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ['label={t("issue.add.sub_issue")}', 'label={tPlane("Add subtask")}'],
      ['icon={<RelationsOutline className="size-3.5 shrink-0" />}', 'icon={<><RelationsOutline className="size-3.5 shrink-0" /><span className="text-13">{tPlane("Relation")}</span></>}'],
      ['aria-label={t("issue.add.link")}', 'label={tPlane("Link")}'],
      ['aria-label={t("common.attach")}', 'label={tPlane("Attach")}'],
    ],
  },
  // "Agregar elemento de trabajo padre" se salía de la columna.
  {
    file: "apps/web/components/issues/issue-detail/parent-select.tsx",
    rules: [
      ['import { useTranslation } from "@plane/i18n";', 'import { useTranslation } from "@plane/i18n";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ['<span className="grow text-left text-body-xs-regular text-placeholder">{t("issue.add.parent")}</span>', '<span className="min-w-0 grow truncate text-left text-body-xs-regular text-placeholder">{tPlane("Add parent")}</span>'],
    ],
  },

  // ---- Diseño ----
  // Sin fondo propio, el texto oscuro quedaba sobre el degradado del marco (theme/shell.css). El mismo fondo que "Crear espacio de trabajo".
  {
    file: "apps/web/app/(all)/invitations/page.tsx",
    rules: [
      ['"flex h-full flex-col gap-y-2 overflow-hidden sm:flex-row sm:gap-y-0"', '"flex h-full flex-col gap-y-2 overflow-hidden bg-surface-1 sm:flex-row sm:gap-y-0"'],
      IMPORT_TPLANE,
      ["{ROLE[invitation.role]}", "{tPlane(ROLE[invitation.role])}"],
    ],
  },
  {
    file: "apps/web/app/(all)/workspace-invitations/page.tsx",
    rules: [
      ['"flex h-full w-full flex-col items-center justify-center px-3"', '"flex h-full w-full flex-col items-center justify-center bg-surface-1 px-3"'],
      // Toda la pantalla está escrita en inglés. useTranslation() la vuelve a dibujar cuando llega el idioma del perfil.
      ['import { SLUG_REGEX } from "@plane/utils";', 'import { SLUG_REGEX } from "@plane/utils";\nimport { useTranslation } from "@plane/i18n";\nimport { tPlane } from "@mawesi/plane-texts";'],
      ["const { data: currentUser } = useUser();", "const { data: currentUser } = useUser();\n  useTranslation();"],
      [/title=\{`(You have been invited to |You are already a member of )\$\{invitationDetail\.workspace\.name\}`\}/g, 'title={tPlane("$1") + invitationDetail.workspace.name}'],
      [/title="(INVITATION NOT FOUND|This invitation link is not active anymore\.)"/g, 'title={tPlane("$1")}'],
      [/description="(Your workspace is where [^"]+ in your )Plane account\."/g, `description={tPlane("$1${PRODUCT_NAME} account.")}`],
      ['!currentUser ? "Sign in to continue" : "Continue to home"', 'tPlane(!currentUser ? "Sign in to continue" : "Continue to home")'],
      [/label: "(Accept|Ignore)"/g, 'label: tPlane("$1")'],
      [/label="([^"]+)"/g, 'label={tPlane("$1")}'],
    ],
  },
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
