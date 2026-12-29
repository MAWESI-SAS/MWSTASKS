/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Aviso de que algo no se pudo cargar, con el botón de reintentar: un error no se puede ver igual que "no hay nada".
 * En una pantalla de configuración (`settings`), mientras está a la vista no se puede guardar: el formulario tiene los
 * valores por defecto y guardarlos borraría la configuración real.
 */
import { useT } from "../i18n";
import { Button } from "../plane";

export function LoadError({ onRetry, settings = false }: { onRetry: () => unknown; settings?: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-subtle bg-surface-1 px-3 py-2" role="alert" data-mawesi="load-error">
      <span className="text-13 text-danger-primary">{t(settings ? "settings.load_error" : "common.load_error")}</span>
      <Button type="button" variant="secondary" size="lg" onClick={() => void onRetry()} data-mawesi="load-retry">
        {t("settings.retry")}
      </Button>
    </div>
  );
}
