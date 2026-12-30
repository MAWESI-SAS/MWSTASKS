/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Título de la tarea: en el diseño nuevo, dentro de la banda (ver design/slots.ts). Lo dibuja Plane.
 */
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { IssueTitleInput as Upstream } from "@upstream/components/issues/title-input";
import { isNew } from "../../design/mode";
import { useSlot } from "../../design/slots";

export * from "@upstream/components/issues/title-input";

const Next = (props: ComponentProps<typeof Upstream>) => {
  const place = useSlot("title", props.issueId);
  return place ? createPortal(<Upstream {...props} />, place) : <Upstream {...props} />;
};

export const IssueTitleInput = isNew ? Next : Upstream;
