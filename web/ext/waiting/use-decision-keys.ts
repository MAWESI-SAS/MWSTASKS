/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * A aprueba y D devuelve lo que se está leyendo. No hacen nada mientras se escribe, ni con una ventana o un menú abierto.
 */
import { useEffect, useRef } from "react";
import { keyReader } from "./logic";

const BUSY = "input, textarea, select, [contenteditable=true], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox]";

type TActs = { approve?: () => void; back?: () => void };

/** Sin `acts` sigue escuchando: para saber si la tecla viene después de otra tiene que haberlas visto todas. */
export const useDecisionKeys = (acts: TActs | null) => {
  const now = useRef(acts);
  useEffect(() => {
    now.current = acts;
  });
  useEffect(() => {
    const read = keyReader();
    const onKey = (e: KeyboardEvent) => {
      const what = read(e);
      const act = what && now.current?.[what];
      if (!act || e.defaultPrevented || (e.target instanceof Element && e.target.closest(BUSY))) return;
      e.preventDefault(); // si no, la "d" quedaría escrita en el campo que se abre
      act();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
};
