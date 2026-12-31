/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo de Plane que usa SOLO la pantalla "Te toca". Está aparte de ext/plane.ts porque ese se descarga siempre, y el editor
 * con el que Plane muestra los comentarios pesa.
 */
export { LiteTextEditor } from "@/components/editor/lite-text";
export { useWorkspace } from "@/hooks/store/use-workspace";
