/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El comentario que se está leyendo, con el lector de Plane: tablas, código, enlaces y menciones se ven como en la tarea.
 * Uno solo a la vez: cada lector es un editor entero y con decenas el navegador se frena.
 */
import { observer } from "mobx-react";
import { LiteTextEditor, useWorkspace } from "./plane";

type Props = { ws: string; projectId: string; id: string; html: string };

const Comment = observer(function Comment({ ws, projectId, id, html }: Props) {
  const { currentWorkspace } = useWorkspace();
  if (!currentWorkspace) return null;
  return (
    <LiteTextEditor
      key={id}
      id={id}
      editable={false}
      initialValue={html}
      workspaceId={currentWorkspace.id}
      workspaceSlug={ws}
      projectId={projectId}
      containerClassName="p-0!"
      parentClassName="border-none"
      displayConfig={{ fontSize: "small-font" }}
    />
  );
});

export default Comment;
