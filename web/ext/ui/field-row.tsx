/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Fila "ícono, nombre, valor" de la columna de datos de una tarea. Como SidebarPropertyListItem de Plane, pero el
 * nombre ocupa una sola línea: si no entra se corta con "…" y el nombre completo (y la descripción, si hay) sale al
 * pasar el mouse. Así todas las filas tienen la misma altura.
 */
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Tooltip } from "../plane";
import type { IconType } from "./icons";

export function FieldRow({ icon: Icon, name, description, children }: { icon: IconType; name: string; description?: string; children: ReactNode }) {
  const [cut, setCut] = useState(false);
  const labelRef = useRef<HTMLSpanElement>(null);
  const help = description?.trim();
  useEffect(() => {
    const el = labelRef.current;
    if (!el) return;
    const measure = () => setCut(el.scrollWidth > el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [name]);
  return (
    <div className="flex items-start gap-2">
      <Tooltip tooltipContent={help ? `${name}: ${help}` : name} align="start" disabled={!cut && !help}>
        <div className="flex h-7.5 w-30 min-w-0 shrink-0 items-center gap-1.5 text-body-xs-regular text-tertiary">
          <Icon className="size-4 shrink-0" />
          <span ref={labelRef} className="truncate">
            {name}
          </span>
        </div>
      </Tooltip>
      <div className="flex min-w-0 grow flex-nowrap items-center gap-1">{children}</div>
    </div>
  );
}
