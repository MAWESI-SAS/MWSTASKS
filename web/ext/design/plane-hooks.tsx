/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que usa issue-detail/root.tsx de Plane, que parcha text-patches.ts (alias "@mawesi/design").
 */
import { Suspense, lazy, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { DesignBoundary } from "./boundary";
import { isNew } from "./mode";
import type { TTaskBandProps } from "./task-band";

const load = () => import("./task-band");
const Band = lazy(load);
// Se pide al arrancar y no al abrir la primera tarea: si no, el título se ve un instante fuera de la banda.
if (isNew) void load().catch(() => undefined);

/** Marca el contenedor de la tarea mientras tenga la banda (reglas `[data-mw-task]` de design.css). No se hace con `:has()`:
 * con cada comentario que Plane agrega adentro, el navegador recalcularía los estilos de la página entera. */
const Marked = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current?.parentElement;
    box?.setAttribute("data-mw-task", "");
    return () => box?.removeAttribute("data-mw-task");
  }, []);
  return (
    <div ref={ref} className="mw-task-box">
      {children}
    </div>
  );
};

/** La banda de la tarea. Con el diseño de siempre no dibuja nada. */
export const TaskBand = (props: TTaskBandProps) =>
  isNew ? (
    <DesignBoundary>
      <Marked>
        <Suspense fallback={<div className="mw-task mw-task-wait" />}>
          <Band key={props.issueId} {...props} />
        </Suspense>
      </Marked>
    </DesignBoundary>
  ) : null;
