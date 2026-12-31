/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Rutas propias. Plane fusiona por archivo de layout (app/routes/helper.ts → mergeRoutes), así que para
 * quedar dentro del workspace repetimos la cadena de layouts de Plane (LAYOUT_CHAIN). Si Plane renombra
 * alguno, scripts/assemble-web.sh falla antes de compilar.
 * Rutas de archivo relativas a apps/web/app (appDirectory de React Router).
 */
import { layout, route } from "@react-router/dev/routes";
import type { RouteConfigEntry } from "@react-router/dev/routes";

export const LAYOUT_CHAIN = [
  "./(all)/layout.tsx",
  "./(all)/[workspaceSlug]/layout.tsx",
  "./(all)/[workspaceSlug]/(projects)/layout.tsx",
] as const;

export const PROJECT_LAYOUT = "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/layout.tsx";

export const SETTINGS_CHAIN = [
  "./(all)/[workspaceSlug]/(settings)/layout.tsx",
  "./(all)/[workspaceSlug]/(settings)/settings/projects/layout.tsx",
  "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/layout.tsx",
] as const;

/** Layout de Configuración del workspace (barra lateral + control de acceso por URL con WORKSPACE_SETTINGS_ACCESS). */
export const WORKSPACE_SETTINGS_LAYOUT = "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/layout.tsx";

export const extendedRoutes: RouteConfigEntry[] = [
  route("mawesi/ping", "../ext/pages/ping.tsx"),
  layout(LAYOUT_CHAIN[0], [
    layout(LAYOUT_CHAIN[1], [
      layout(LAYOUT_CHAIN[2], [
        layout("../ext/pages/waiting/layout.tsx", [
          route(":workspaceSlug/mawesi/te-toca", "../ext/pages/waiting/page.tsx"),
        ]),
        layout("../ext/pages/worklog-report/layout.tsx", [
          route(":workspaceSlug/mawesi/horas", "../ext/pages/worklog-report/page.tsx"),
        ]),
        layout("../ext/pages/wiki/layout.tsx", [
          route(":workspaceSlug/mawesi/wiki", "../ext/pages/wiki/page.tsx"),
        ]),
        layout("../ext/pages/workload/layout.tsx", [
          route(":workspaceSlug/mawesi/carga", "../ext/pages/workload/page.tsx"),
        ]),
        // Dentro del layout del proyecto: ProjectAuthWrapper controla el acceso y carga estados y módulos.
        layout(PROJECT_LAYOUT, [
          layout("../ext/pages/table/layout.tsx", [
            route(":workspaceSlug/projects/:projectId/mawesi-tabla", "../ext/pages/table/page.tsx"),
          ]),
          layout("../ext/pages/capacity/layout.tsx", [
            route(":workspaceSlug/projects/:projectId/mawesi-capacidad", "../ext/pages/capacity/page.tsx"),
          ]),
          layout("../ext/pages/flow/layout.tsx", [
            route(":workspaceSlug/projects/:projectId/mawesi-flujo", "../ext/pages/flow/page.tsx"),
          ]),
        ]),
      ]),
      layout(SETTINGS_CHAIN[0], [
        layout(WORKSPACE_SETTINGS_LAYOUT, [
          route(":workspaceSlug/settings/mawesi-repos", "../ext/pages/code-settings/page.tsx"),
        ]),
        layout(SETTINGS_CHAIN[1], [
          layout(SETTINGS_CHAIN[2], [
            route(":workspaceSlug/settings/projects/:projectId/mawesi-campos", "../ext/pages/properties-settings/page.tsx"),
            route(":workspaceSlug/settings/projects/:projectId/mawesi-tipos", "../ext/pages/types-settings/page.tsx"),
            route(":workspaceSlug/settings/projects/:projectId/mawesi-sla", "../ext/pages/sla-settings/page.tsx"),
            route(":workspaceSlug/settings/projects/:projectId/mawesi-plantillas", "../ext/pages/templates-settings/page.tsx"),
            route(":workspaceSlug/settings/projects/:projectId/mawesi-reglas", "../ext/pages/automations-settings/page.tsx"),
            route(":workspaceSlug/settings/projects/:projectId/mawesi-tablero", "../ext/pages/board-settings/page.tsx"),
          ]),
        ]),
      ]),
    ]),
  ]),
];
