/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { pageLocale } from "../lib/page-locale";

/** 90 → "1,5" (horas con 1 decimal, en el formato de la persona). Para tableros donde "h min" ocupa mucho. */
export const formatHours = (total: number): string => (total / 60).toLocaleString(pageLocale(), { maximumFractionDigits: 1 });
