/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Inicio. En el diseño nuevo va el mapa de tareas arriba y el Inicio de Plane, completo, al lado de "Tus tareas": si lo
 * nuestro falla, queda el de Plane.
 */
import { Suspense, lazy } from "react";
import { WorkspaceHomeView as Upstream } from "@upstream/components/home/root";
import { DesignBoundary } from "../../design/boundary";
import { isNew } from "../../design/mode";

const Home = lazy(() => import("../../design/home-view"));

const Next = () => (
  <div className="mw-home">
    <DesignBoundary>
      <Suspense fallback={<div className="mawesi-topbar mw-hero mw-hero-wait" />}>
        <Home />
      </Suspense>
    </DesignBoundary>
    <div className="mw-home-plane">
      <Upstream />
    </div>
  </div>
);

export const WorkspaceHomeView = isNew ? Next : Upstream;
