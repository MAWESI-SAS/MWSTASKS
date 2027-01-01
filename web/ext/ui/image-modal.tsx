/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Una imagen adjunta en grande, sin salir de la pantalla.
 */
import { useT } from "../i18n";
import { IconButton } from "../plane";
import { Download, X } from "./icons";
import { MODAL_WIDTH, MawesiModal } from "./modal";

type Props = { isOpen: boolean; onClose: () => void; name: string; url: string };

export const ImageModal = ({ isOpen, onClose, name, url }: Props) => {
  const t = useT();
  return (
    <MawesiModal isOpen={isOpen} onClose={onClose} width={MODAL_WIDTH.IMAGE}>
      <div className="flex items-center gap-3 px-4 py-3" data-mawesi="attachment-preview">
        <span className="min-w-0 grow truncate text-14 font-medium">{name}</span>
        <a href={url} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 text-13 text-accent-primary hover:underline">
          <Download className="size-3.5" />
          {t("detail.download")}
        </a>
        <IconButton variant="ghost" size="lg" icon={X} aria-label={t("detail.close")} onClick={onClose} />
      </div>
      <img src={url} alt={name} className="mx-auto max-h-[80vh] max-w-full rounded-b-lg object-contain" />
    </MawesiModal>
  );
};
