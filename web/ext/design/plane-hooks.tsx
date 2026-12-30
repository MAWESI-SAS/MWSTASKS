/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que usa issue-detail/root.tsx de Plane, que parcha text-patches.ts (alias "@mawesi/design").
 */
import { Suspense, lazy } from "react";
import { DesignBoundary } from "./boundary";
import { isNew } from "./mode";
import type { TTaskBandProps } from "./task-band";

const load = () => import("./task-band");
const Band = lazy(load);
// Se pide al arrancar y no al abrir la primera tarea: si no, el título se ve un instante fuera de la banda.
if (isNew) void load().catch(() => undefined);

/** La banda de la tarea. Con el diseño de siempre no dibuja nada. */
export const TaskBand = (props: TTaskBandProps) =>
  isNew ? (
    <DesignBoundary>
      <Suspense fallback={<div className="mw-task mw-task-wait" />}>
        <Band key={props.issueId} {...props} />
      </Suspense>
    </DesignBoundary>
  ) : null;
