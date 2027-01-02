/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * En lugar de "Danos una estrella en GitHub" (de Plane): enlace al código fuente de MWSTASKS.
 * Cumple AGPL-3.0 §13 (ofrecer el código a quien usa el sistema por la red).
 * En la barra del diseño de siempre lleva al lado el botón para pasar al nuevo; la banda nueva tiene el suyo para volver.
 */
import { Code2, LayoutTemplate } from "../../ui/icons";
import { goNew, isNew } from "../../design/mode";
import { useT } from "../../i18n";
import { SOURCE_URL } from "../../brand/brand";

const LOOK = "flex flex-shrink-0 items-center gap-1.5 rounded-sm bg-layer-2 px-3 py-1.5 text-primary";
const LABEL = "hidden text-11 font-medium sm:hidden md:block";

export function StarUsOnGitHubLink() {
  const t = useT();
  return (
    <>
      {!isNew && (
        <button type="button" aria-label={t("design.go_hint")} title={t("design.go_hint")} className={LOOK} onClick={goNew} data-mawesi="design-go">
          <LayoutTemplate className="size-4" aria-hidden="true" />
          <span className={LABEL}>{t("design.go")}</span>
        </button>
      )}
      <a
        aria-label={t("brand.source_code")}
        title={t("brand.source_code_hint")}
        className={LOOK}
        href={SOURCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-mawesi="source-link"
      >
        <Code2 className="size-4" aria-hidden="true" />
        <span className={LABEL}>{t("brand.source_code")}</span>
      </a>
    </>
  );
}
