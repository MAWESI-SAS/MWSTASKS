/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Ítems del proyecto en el menú lateral de Plane + "Tabla", "Capacidad" y "Flujo" (vistas propias) + árbol
 * "Carpeta > Lista".
 * Usa la prop additionalNavigationItems que Plane ya trae (y que nadie le pasa en CE).
 * El árbol reemplaza al ítem "Módulos": `folders/tree.css` lo oculta dentro de [data-mawesi=project-nav].
 */
import { useCallback } from "react";
import type { ComponentProps } from "react";
import { ProjectNavigation as Upstream } from "@upstream/components/workspace/sidebar/project-navigation";
import { ModuleTree } from "../../folders/module-tree";
import { useProjectItems } from "../../projects/nav-items";

export * from "@upstream/components/workspace/sidebar/project-navigation";

export const ProjectNavigation = (props: ComponentProps<typeof Upstream>) => {
  const ours = useProjectItems();
  const { additionalNavigationItems: theirs } = props;
  const extra = useCallback((ws: string, pid: string) => [...(theirs?.(ws, pid) ?? []), ...ours(ws, pid)], [theirs, ours]);
  return (
    <>
      <div className="contents" data-mawesi="project-nav">
        <Upstream {...props} additionalNavigationItems={extra} />
      </div>
      <ModuleTree workspaceSlug={props.workspaceSlug} projectId={props.projectId} />
    </>
  );
};
