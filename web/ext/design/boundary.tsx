/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Si algo del diseño nuevo falla, la persona no se queda sin pantalla: con `escape` vuelve sola al diseño anterior; sin
 * él, desaparece solo la pieza que falló.
 */
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { goBack } from "./mode";

type Props = { children: ReactNode; escape?: boolean };

export class DesignBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[mawesi] diseño nuevo:", error, info.componentStack);
    if (this.props.escape) goBack(true);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
