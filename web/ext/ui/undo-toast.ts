/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Aviso de algo hecho, con su botón para deshacerlo una sola vez. Plane no cierra el aviso al usar el botón: seguiría a la
 * vista, y un segundo clic repetiría los pedidos.
 */
import { TOAST_TYPE, dismissToast, setToast } from "../plane";

export const undoToast = (title: string, label: string, undo: () => Promise<unknown>) => {
  let used = false;
  const id = setToast({
    type: TOAST_TYPE.SUCCESS,
    title,
    actionItems: [
      {
        label,
        onClick: () => {
          if (used) return;
          used = true;
          dismissToast(id);
          void undo();
        },
      },
    ],
  });
};
