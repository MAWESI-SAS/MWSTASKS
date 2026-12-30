/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Barra superior de Plane dentro de .mawesi-topbar (display: contents → no cambia el layout), para que sus
 * colores sean blancos sobre el gradiente MAWESI (ver theme/shell.css).
 * También monta el aviso del cronómetro: la barra está en todas las pantallas del workspace.
 * Con el diseño nuevo (design/mode.ts) dibuja la banda en su lugar. Se descarga solo para quien lo usa. Si la banda
 * falla, la página vuelve sola al diseño de siempre y lo avisa.
 */
import { Suspense, lazy, useEffect, useLayoutEffect } from "react";
import { TopNavigationRoot as Upstream } from "@upstream/components/navigation/top-navigation-root";
import { DesignBoundary } from "../../design/boundary";
import { goNew, isNew, paint, takeFailure } from "../../design/mode";
import { tNow } from "../../i18n";
import { TOAST_TYPE, setToast } from "../../plane";
import { RunningTimer } from "../../worklog/running-timer";

const load = () => import("../../design/top-band");
const TopBand = lazy(load);
if (isNew) void load().catch(() => undefined); // se pide al arrancar; si falla, lo maneja DesignBoundary

// El aviso va fuera de .mawesi-topbar (que pinta todo en blanco); es fixed, así que no cambia el layout.
const Classic = () => {
  useEffect(() => {
    if (takeFailure())
      setToast({ type: TOAST_TYPE.WARNING, title: tNow("design.failed"), message: tNow("design.failed_help"), actionItems: [{ label: tNow("design.retry"), onClick: goNew }] });
  }, []);
  return (
    <>
      <div className="mawesi-topbar" data-mawesi="topbar">
        <Upstream />
      </div>
      <RunningTimer />
    </>
  );
};

const Next = () => {
  useLayoutEffect(paint, []);
  return (
    <DesignBoundary escape>
      <Suspense fallback={<div className="mw-band" aria-hidden="true" />}>
        <TopBand />
      </Suspense>
    </DesignBoundary>
  );
};

export const TopNavigationRoot = isNew ? Next : Classic;
