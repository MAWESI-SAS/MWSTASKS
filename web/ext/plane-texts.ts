/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Textos que Plane escribió en inglés dentro del código, sin pasar por sus traducciones (pantallas de acceso), y los
 * nombres más cortos del detalle de la tarea. text-patches.ts envuelve cada uno con tPlane(). Si Plane cambia un texto y no está acá, se ve en inglés: no se rompe.
 */
import { PRODUCT_NAME } from "./brand/brand";
import { isSpanish } from "./i18n";

const ES: Record<string, string> = {
  "Work in all dimensions.": "Todo tu trabajo en un solo lugar.",
  [`Welcome back to ${PRODUCT_NAME}.`]: `Te damos la bienvenida a ${PRODUCT_NAME}.`,
  [`Create your ${PRODUCT_NAME} account.`]: `Crea tu cuenta de ${PRODUCT_NAME}.`,
  "Create an account to start managing work with your team.": "Crea una cuenta para empezar a trabajar con tu equipo.",
  "Log in to start managing work with your team.": "Inicia sesión para empezar a trabajar con tu equipo.",
  "Sign in": "Iniciar sesión",
  "Sign up": "Crear cuenta",
  "Sign in with Microsoft": "Iniciar sesión con Microsoft",
  "Sign up with Microsoft": "Crear cuenta con Microsoft",
  "Continue with Microsoft": "Continuar con Microsoft",
  "By signing in": "Al iniciar sesión",
  "By creating an account": "Al crear una cuenta",
  ", you understand and agree to \n our ": ", aceptas nuestros \n ",
  "Terms of Service": "Términos del servicio",
  " and ": " y la ",
  "Privacy Policy": "Política de privacidad",
  or: "o",
  // Detalle de la tarea
  Activity: "Historial",
  "Add parent": "Agregar padre",
  "Add subtask": "Agregar subtarea",
  Relation: "Relación",
  Link: "Enlace",
  Attach: "Adjuntar",
  "Saving...": "Guardando…",
  Saved: "Guardado",
  Subscribe: "Seguir",
  Unsubscribe: "Dejar de seguir",
};

export const tPlane = <T,>(text: T): T => (typeof text === "string" && isSpanish() ? ((ES[text] ?? text) as T) : text);
