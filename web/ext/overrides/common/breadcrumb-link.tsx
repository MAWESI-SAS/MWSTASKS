/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Migas de pan: se quita el paso "Modules" (lleva a la página de módulos de Plane). Las listas se ordenan
 * solo desde el árbol "Carpeta > Lista" del menú (ver folders/module-tree.tsx); el resto de migas las pinta Plane.
 * Plane escribió en inglés los nombres de las secciones ("Work Items", "Cycles", "Pages"…): se traducen acá. Solo esos: las
 * demás migas son nombres que puso la persona.
 */
import type { ComponentProps } from "react";
import { useT } from "../../i18n";
import { tPlane } from "../../plane-texts";
import { BreadcrumbLink as Upstream } from "@upstream/components/common/breadcrumb-link";

export * from "@upstream/components/common/breadcrumb-link";

const SECTIONS = new Set<unknown>(["Cycles", "Modules", "Pages", "Views", "Archives"]);
const MODULES_PAGE = /\/projects\/[^/]+\/modules\/?$/;

export function BreadcrumbLink(props: ComponentProps<typeof Upstream>) {
  const t = useT();
  // Marca en lugar de null: el contenedor de Plane agrega el ">" a cada paso; folders/tree.css oculta el paso entero.
  if (props.href && MODULES_PAGE.test(props.href)) return <span hidden data-mawesi="hidden-crumb" />;
  const label = props.label === "Work Items" ? t("nav.work_items") : SECTIONS.has(props.label) ? tPlane(props.label) : props.label;
  return <Upstream {...props} label={label} />;
}
