/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Ventana modal de ext/. Usa la misma librería que los diálogos de Plane, con `data-prevent-outside-click` en TODA la capa
 * (fondo + contenido). Motivo: el peek de Plane se cierra con cualquier clic fuera de él
 * (hooks/use-peek-overview-outside-click.tsx), y el modal vive en un portal fuera del peek. Plane evita eso
 * en sus modales con banderas de su store (isAnyModalOpen), que no podemos ampliar sin editar Plane;
 * su detector sí respeta `data-prevent-outside-click`.
 */
import type { KeyboardEvent, ReactNode } from "react";
import { Dialog } from "../plane";

export const MODAL_WIDTH = { MD: "sm:max-w-md", LG: "sm:max-w-lg", IMAGE: "sm:max-w-5xl" } as const;
const CENTER = "flex items-end sm:items-center justify-center p-4 min-h-full";
const FADE = "transition-all duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: (typeof MODAL_WIDTH)[keyof typeof MODAL_WIDTH];
};

export function MawesiModal({ isOpen, onClose, children, width = MODAL_WIDTH.MD }: Props) {
  // El peek también escucha Escape en el documento: si la tecla llega hasta ahí, se cierran los dos.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.stopPropagation();
    onClose();
  };
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal data-prevent-outside-click="">
        <Dialog.Backdrop forceRender className={`fixed inset-0 z-30 bg-backdrop ${FADE}`} />
        <Dialog.Viewport className="fixed inset-0 z-30 overflow-y-auto">
          <div className={CENTER}>
            <Dialog.Popup
              onKeyDown={onKeyDown}
              className={`relative w-full rounded-lg bg-surface-1 text-left shadow-raised-200 outline-none data-starting-style:scale-95 data-ending-style:scale-95 ${FADE} ${width}`}
            >
              {children}
            </Dialog.Popup>
          </div>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
