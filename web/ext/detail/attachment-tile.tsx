/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Imagen adjunta en miniatura: se abre en grande sin salir de la tarea. El archivo es el original (Plane no hace
 * versiones chicas), por eso se pide recién cuando está por verse.
 */
import { useState } from "react";
import { observer } from "mobx-react";
import type { ComponentProps } from "react";
import { useT } from "../i18n";
import { Icon, IconButton, Menu, MenuContent, MenuItem, MenuTrigger, getFileURL, useIssueDetail } from "../plane";
import { Download, MoreHorizontal, Trash2, X } from "../ui/icons";
import { MODAL_WIDTH, MawesiModal } from "../ui/modal";

type Props = { attachmentId: string; disabled?: boolean; issueServiceType?: Parameters<typeof useIssueDetail>[0]; onBroken: () => void };

const stop: ComponentProps<"div">["onClick"] = (e) => e.stopPropagation();

export const AttachmentTile = observer(function AttachmentTile({ attachmentId, disabled, issueServiceType, onBroken }: Props) {
  const t = useT();
  const {
    attachment: { getAttachmentById },
    toggleDeleteAttachmentModal,
  } = useIssueDetail(issueServiceType);
  const [open, setOpen] = useState(false);
  const file = getAttachmentById(attachmentId);
  if (!file) return null;
  const { name } = file.attributes;
  const url = getFileURL(file.asset_url) ?? "";

  return (
    // Plane abre "elegir archivo" con cualquier clic en la zona de adjuntos: el de la miniatura no tiene que llegar ahí.
    <div role="presentation" className="group/tile relative min-w-0" onClick={stop}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        data-mawesi="attachment-tile"
      >
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          onError={onBroken}
          className="aspect-8/5 w-full rounded-md border border-subtle bg-layer-1 object-cover object-top"
        />
        <span className="mt-1 block truncate text-11 text-secondary" title={name}>
          {name}
        </span>
      </button>
      {!disabled && (
        <div className="absolute top-1 right-1 rounded-md bg-surface-1 opacity-0 shadow-raised-100 group-hover/tile:opacity-100 focus-within:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100">
          <Menu>
            <MenuTrigger render={<IconButton variant="ghost" icon={MoreHorizontal} aria-label={`${t("detail.more")}: ${name}`} data-mawesi="attachment-menu" />} />
            <MenuContent side="bottom" align="end">
              <MenuItem
                label={t("worklog.delete")}
                icon={<Icon icon={Trash2} />}
                variant="danger"
                onClick={() => toggleDeleteAttachmentModal(attachmentId)}
                data-mawesi="attachment-delete"
              />
            </MenuContent>
          </Menu>
        </div>
      )}
      <MawesiModal isOpen={open} onClose={() => setOpen(false)} width={MODAL_WIDTH.IMAGE}>
        <div className="flex items-center gap-3 px-4 py-3" data-mawesi="attachment-preview">
          <span className="min-w-0 grow truncate text-14 font-medium">{name}</span>
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 text-13 text-accent-primary hover:underline">
            <Download className="size-3.5" />
            {t("detail.download")}
          </a>
          <IconButton variant="ghost" size="lg" icon={X} aria-label={t("detail.close")} onClick={() => setOpen(false)} />
        </div>
        <img src={url} alt={name} className="mx-auto max-h-[80vh] max-w-full rounded-b-lg object-contain" />
      </MawesiModal>
    </div>
  );
});
