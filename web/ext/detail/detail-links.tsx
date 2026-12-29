/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * "4 adjuntos · 3 comentarios" arriba de la tarea: dicen cuántos hay y llevan hasta ahí. La descripción se ve entera,
 * así que sin estos enlaces habría que bajar a buscarlos.
 */
import { observer } from "mobx-react";
import { useT } from "../i18n";
import { AttachOutline, ChatOutline, Icon, useIssueDetail, useLocalStorage } from "../plane";
import { ACTIVITY_TAB_KEY } from "./plane-hooks";

/** Lleva a la sección `name` de ESTA tarea: la página y la vista rápida pueden estar abiertas a la vez. */
const jump = (from: HTMLElement, name: string) => {
  let box = from.parentElement;
  let target: HTMLElement | null = null;
  while (box && !target) {
    target = box.querySelector<HTMLElement>(`[data-mawesi-section=${name}]`);
    box = box.parentElement;
  }
  if (!target) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  void target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  target.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); // el teclado sigue desde ahí
};

const LINK = "flex shrink-0 items-center gap-1 rounded-sm text-body-xs-regular text-accent-primary hover:underline";

export const DetailLinks = observer(function DetailLinks({ issueId, disabled }: { issueId: string; disabled: boolean }) {
  const t = useT();
  const {
    openWidgets,
    toggleOpenWidget,
    attachment: { getAttachmentsCountByIssueId },
    comment: { getCommentsByIssueId },
  } = useIssueDetail();
  const { setValue: setTab } = useLocalStorage<string>(ACTIVITY_TAB_KEY, "comment");
  const files = getAttachmentsCountByIssueId(issueId);
  const comments = getCommentsByIssueId(issueId)?.length;

  const toFiles = (el: HTMLElement) => {
    if (!openWidgets.includes("attachments")) toggleOpenWidget("attachments");
    jump(el, "attachments");
  };
  const toComments = (el: HTMLElement) => {
    setTab("comment"); // si la persona dejó abierta "Historial", ahí no hay comentarios
    jump(el, "activity");
  };

  return (
    <div className="ml-auto flex shrink-0 items-center gap-3 pl-2" data-mawesi="detail-links">
      {files > 0 && (
        <button type="button" className={LINK} onClick={(e) => toFiles(e.currentTarget)} data-mawesi="to-attachments">
          <Icon icon={AttachOutline} />
          {files === 1 ? t("detail.attachments_one") : t("detail.attachments").replace("{n}", String(files))}
        </button>
      )}
      {comments !== undefined && (comments > 0 || !disabled) && (
        <button type="button" className={LINK} onClick={(e) => toComments(e.currentTarget)} data-mawesi="to-comments">
          <Icon icon={ChatOutline} />
          {comments === 0 ? t("detail.comment") : comments === 1 ? t("detail.comments_one") : t("detail.comments").replace("{n}", String(comments))}
        </button>
      )}
    </div>
  );
});
