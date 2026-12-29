/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Fila de arriba de la tarea (página y vista rápida): el código de Plane y, a la derecha, los enlaces a adjuntos y
 * comentarios.
 */
import type { ComponentProps } from "react";
import { IssueTypeSwitcher as Upstream } from "@upstream/components/issues/issue-type-switcher";
import { DetailLinks } from "../../detail/detail-links";

export * from "@upstream/components/issues/issue-type-switcher";

export const IssueTypeSwitcher = (props: ComponentProps<typeof Upstream>) => (
  <>
    <Upstream {...props} />
    <DetailLinks issueId={props.issueId} disabled={props.disabled} />
  </>
);
