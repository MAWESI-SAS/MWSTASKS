/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Las secciones propias de cada proyecto. Las usan el menú lateral (los dos diseños) y las pestañas del diseño nuevo.
 */
import { useCallback } from "react";
import { ChartArea, Gauge, Table2 } from "../ui/icons";
import { useT } from "../i18n";
import { EUserPermissions } from "../plane";

/** Función memorizada: Plane la usa como dependencia. sortOrder: Work items es 1; Tabla justo después. Capacidad y Flujo
 * después de Cycles (2) y Modules (3). i18n_key es el nombre: no está en el i18n de Plane y se muestra tal cual. */
export const useProjectItems = () => {
  const t = useT();
  return useCallback(
    (workspaceSlug: string, projectId: string) => {
      const item = (key: string, name: string, slug: string, icon: typeof Table2, sortOrder: number) => ({
        key,
        i18n_key: name,
        name,
        href: `/${workspaceSlug}/projects/${projectId}/${slug}`,
        icon,
        access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
        shouldRender: true,
        sortOrder,
      });
      return [
        item("mawesi_table", t("table.title"), "mawesi-tabla", Table2, 1.5),
        item("mawesi_capacity", t("capacity.title"), "mawesi-capacidad", Gauge, 3.5),
        item("mawesi_flow", t("flow.title"), "mawesi-flujo", ChartArea, 3.6),
      ];
    },
    [t]
  );
};
