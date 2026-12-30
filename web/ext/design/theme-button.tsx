/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Claro u oscuro con un clic, desde la banda. Guarda donde ya guarda Plane (el tema del perfil), así vale en cualquier
 * equipo, y a diferencia de sus menús no recarga. "Preferencia del sistema" y los demás temas siguen en Preferencias.
 */
import { useRef } from "react";
import { observer } from "mobx-react";
import { useT } from "../i18n";
import { TOAST_TYPE, Tooltip, setToast, useUserProfile } from "../plane";
import { Moon, Sun } from "../ui/icons";
import { opposite } from "./mode";
import { useTheme } from "./plane";

export const ThemeButton = observer(function ThemeButton() {
  const t = useT();
  const { theme = "system", resolvedTheme = "light", setTheme } = useTheme();
  const { data: profile, updateUserTheme } = useUserProfile();
  const saving = useRef(false);
  const next = opposite(theme === "custom" ? (profile?.theme?.darkPalette ? "dark" : "light") : resolvedTheme);
  const label = t(next.startsWith("dark") ? "design.dark" : "design.light");

  const change = async () => {
    if (saving.current) return; // dos clics seguidos: el segundo pedido podría llegar antes que el primero
    saving.current = true;
    setTheme(next);
    try {
      await updateUserTheme({ theme: next });
    } catch {
      setTheme(theme);
      setToast({ type: TOAST_TYPE.ERROR, title: t("design.theme_failed"), message: t("design.theme_failed_help") });
    } finally {
      saving.current = false;
    }
  };

  return (
    <Tooltip tooltipContent={label}>
      <button type="button" className="mw-round" onClick={() => void change()} aria-label={label} data-mawesi="design-theme">
        {next.startsWith("dark") ? <Moon className="size-4.5" aria-hidden="true" /> : <Sun className="size-4.5" aria-hidden="true" />}
      </button>
    </Tooltip>
  );
});
