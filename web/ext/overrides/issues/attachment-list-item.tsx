/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Un adjunto de la tarea: las imágenes en miniatura; los demás archivos (y la imagen que no se puede dibujar), como los
 * muestra Plane, en una fila entera de la grilla que arma text-patches.ts.
 */
import { useState } from "react";
import type { ComponentProps } from "react";
import { observer } from "mobx-react";
import { IssueAttachmentsListItem as Upstream } from "@upstream/components/issues/attachment/attachment-list-item";
import { AttachmentTile } from "../../detail/attachment-tile";
import { isImage } from "../../detail/attachments";
import { useIssueDetail } from "../../plane";

export const IssueAttachmentsListItem = observer(function IssueAttachmentsListItem(props: ComponentProps<typeof Upstream>) {
  const {
    attachment: { getAttachmentById },
  } = useIssueDetail(props.issueServiceType);
  const [broken, setBroken] = useState(false);
  if (!broken && isImage(getAttachmentById(props.attachmentId))) return <AttachmentTile {...props} onBroken={() => setBroken(true)} />;
  return (
    <div className="col-span-full min-w-0 [&>button]:w-full">
      <Upstream {...props} />
    </div>
  );
});
