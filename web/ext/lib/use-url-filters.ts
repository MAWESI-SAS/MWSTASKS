/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Filtros de una pantalla en la URL: siguen ahí al abrir una tarea y volver, al recargar o al pasar el link.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

type TPatch = Record<string, string | null | undefined>;

/** Lee la URL y cambia varios filtros de una vez (vacío = se saca). Dos `patch` seguidos se pisan: van juntos en uno. */
export const useUrlFilters = () => {
  const [params, setParams] = useSearchParams();
  const patch = useCallback(
    (values: TPatch) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );
  return [params, patch] as const;
};

const WRITE_MS = 400;

/**
 * Texto que se escribe (una búsqueda). Lo que se ve cambia con cada tecla; la URL, al dejar de escribir o al salir del
 * campo (`save`): cambiarla vuelve a dibujar toda la aplicación.
 */
export const useUrlText = (key: string, [params, patch]: ReturnType<typeof useUrlFilters>) => {
  const saved = params.get(key) ?? "";
  const [text, setText] = useState(saved);
  const written = useRef(saved);
  const save = useCallback(() => {
    if (text === written.current) return;
    written.current = text;
    patch({ [key]: text });
  }, [key, text, patch]);
  useEffect(() => {
    const timer = window.setTimeout(save, WRITE_MS);
    return () => window.clearTimeout(timer);
  }, [save]);
  // La URL cambió desde afuera (atrás, adelante o un link a la misma pantalla).
  useEffect(() => {
    if (saved === written.current) return;
    written.current = saved;
    setText(saved);
  }, [saved]);
  return { text, setText, saved, save };
};
