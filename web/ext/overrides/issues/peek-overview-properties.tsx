/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Los mismos datos de la columna derecha, en la vista rápida y en el celular (ahí van dentro de la página).
 */
import type { ComponentProps } from "react";
import type { PeekOverviewProperties as Upstream } from "@upstream/components/issues/peek-overview/properties";
import { IssueDetailSidebarSections } from "@upstream/components/issues/issue-detail/sidebar-sections";
import { DetailPanels } from "../../detail/detail-panels";

export const PeekOverviewProperties = (props: ComponentProps<typeof Upstream>) => (
  <div data-mawesi="peek-panel" className="w-full border-b border-subtle pt-6">
    <DetailPanels workspaceSlug={props.workspaceSlug} projectId={props.projectId} issueId={props.issueId} disabled={props.disabled}>
      <IssueDetailSidebarSections {...props} />
    </DetailPanels>
  </div>
);
