/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Estado, prioridad, responsables y fechas de la tarea: en el diseño nuevo, dentro de la banda (ver design/slots.ts). Lo dibuja Plane.
 */
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { IssueDetailMetaRow as Upstream } from "@upstream/components/issues/issue-detail/detail-meta-row";
import { isNew } from "../../design/mode";
import { useSlot } from "../../design/slots";

export * from "@upstream/components/issues/issue-detail/detail-meta-row";

const Next = (props: ComponentProps<typeof Upstream>) => {
  const place = useSlot("meta", props.issueId);
  return place ? createPortal(<Upstream {...props} />, place) : <Upstream {...props} />;
};

export const IssueDetailMetaRow = isNew ? Next : Upstream;
