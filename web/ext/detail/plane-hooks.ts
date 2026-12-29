/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que usan los archivos de Plane del detalle de la tarea que parcha text-patches.ts (alias "@mawesi/detail").
 */
import { useIssueDetail } from "../plane";
import { imagesFirst as sortImagesFirst } from "./attachments";
import type { TFile } from "./attachments";

/** Donde Plane guarda la pestaña elegida (Comentarios, Historial, Todo). */
export const ACTIVITY_TAB_KEY = "issue_activity_active_tab";

/** " 3" para la pestaña de comentarios; vacío si no hay o no cargaron. Dentro de un componente observer. */
export const useCommentCount = (issueId: string): string => {
  const { comment } = useIssueDetail();
  const n = comment.getCommentsByIssueId(issueId)?.length;
  return n ? ` ${n}` : "";
};

export const imagesFirst = (ids: string[] | undefined, byId: (id: string) => TFile | undefined) => ids && sortImagesFirst(ids, byId);
