/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Encabezado de cada pantalla. En el diseño nuevo es parte de la banda y, dentro de un proyecto, lleva las pestañas con
 * sus secciones. En el de siempre es el de Plane, sin nada alrededor.
 */
import { Suspense, lazy } from "react";
import { useParams } from "react-router";
import { AppHeader as Upstream } from "@upstream/components/core/app-header";
import type { AppHeaderProps } from "@upstream/components/core/app-header";
import { DesignBoundary } from "../../design/boundary";
import { isNew } from "../../design/mode";

export type { AppHeaderProps };
const load = () => import("../../design/project-tabs");
const ProjectTabs = lazy(load);
if (isNew) void load().catch(() => undefined); // se pide al arrancar, como la banda

const Next = (props: AppHeaderProps) => {
  const { workspaceSlug, projectId } = useParams();
  return (
    <div className="mawesi-topbar mw-head" data-mawesi="design-head">
      <Upstream {...props} />
      {workspaceSlug && projectId && (
        <DesignBoundary>
          <Suspense fallback={<div className="mw-tabs" />}>
            <ProjectTabs workspaceSlug={workspaceSlug} projectId={projectId} />
          </Suspense>
        </DesignBoundary>
      )}
    </div>
  );
};

export const AppHeader = isNew ? Next : Upstream;
