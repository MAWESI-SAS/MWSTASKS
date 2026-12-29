/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Columna derecha de la página de una tarea, con UN solo desplazamiento: primero lo propio (campos, horas…) y al final
 * las secciones de Plane. El archivo de Plane es solo el marco con desplazamiento de esas secciones, por eso se toman
 * directo: dentro de ese marco quedarían dos desplazamientos.
 */
import type { ComponentProps } from "react";
import type { IssueDetailsSidebar as Upstream } from "@upstream/components/issues/issue-detail/sidebar";
import { IssueDetailSidebarSections } from "@upstream/components/issues/issue-detail/sidebar-sections";
import { DetailPanels } from "../../detail/detail-panels";

export const IssueDetailsSidebar = ({ isEditable, ...props }: ComponentProps<typeof Upstream>) => (
  <div data-mawesi="sidebar-panel" className="h-full w-full overflow-x-hidden overflow-y-auto px-6 py-6">
    <DetailPanels workspaceSlug={props.workspaceSlug} projectId={props.projectId} issueId={props.issueId} disabled={!isEditable}>
      <IssueDetailSidebarSections {...props} disabled={!isEditable} />
    </DetailPanels>
  </div>
);
