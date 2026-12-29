/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Sección "Archivos adjuntos": la de Plane, dentro de un bloque con nombre para que el enlace de arriba sepa adónde ir.
 * El borde y el espacio pasan al bloque, porque Plane los pone según qué sección es la primera y cuál la última.
 */
import type { ComponentProps } from "react";
import { AttachmentsCollapsible as Upstream } from "@upstream/components/issues/issue-detail-widgets/attachments/root";

export * from "@upstream/components/issues/issue-detail-widgets/attachments/root";

export const AttachmentsCollapsible = (props: ComponentProps<typeof Upstream>) => (
  <div data-mawesi-section="attachments" className="border-b border-subtle py-4 first:pt-0 last:border-0 [&>section]:border-0 [&>section]:py-0">
    <Upstream {...props} />
  </div>
);
