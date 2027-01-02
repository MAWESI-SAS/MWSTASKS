/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Estado, prioridad, responsables y fechas de la tarea: en el diseño nuevo, dentro de la banda (ver design/slots.ts). Lo
 * dibuja Plane. Debajo, en los dos diseños, la franja que dice en qué está el empleado AI.
 */
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { IssueDetailMetaRow as Upstream } from "@upstream/components/issues/issue-detail/detail-meta-row";
import { isNew } from "../../design/mode";
import { useSlot } from "../../design/slots";
import { AgentStrip } from "../../detail/agent-strip";

export * from "@upstream/components/issues/issue-detail/detail-meta-row";

type Props = ComponentProps<typeof Upstream>;

const Next = (props: Props) => {
  const place = useSlot("meta", props.issueId);
  return place ? createPortal(<Upstream {...props} />, place) : <Upstream {...props} />;
};
const Row = isNew ? Next : Upstream;

export const IssueDetailMetaRow = (props: Props) => (
  <>
    <Row {...props} />
    <AgentStrip key={props.issueId} workspaceSlug={props.workspaceSlug} projectId={props.projectId} issueId={props.issueId} />
  </>
);
