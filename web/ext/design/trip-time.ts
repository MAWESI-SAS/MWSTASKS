/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type { TKey } from "../i18n";

type T = (key: TKey) => string;

/** Tiempo hábil de un tramo: "35 min", "3 h", "2 días". Sin minutos hábiles, fue de noche, en fin de semana o festivo. */
export const legTime = (minutes: number, dayMinutes: number, t: T): string => {
  if (minutes < 1) return t("trip.off_hours");
  if (minutes < 60) return `${minutes} min`;
  if (minutes < dayMinutes) return `${Math.round(minutes / 60)} h`;
  const days = Math.round(minutes / dayMinutes);
  return days === 1 ? t("trip.day") : t("trip.days").replace("{n}", String(days));
};
