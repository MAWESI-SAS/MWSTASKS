/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Pone en español las frases que Plane arma en inglés para el historial, la actividad del perfil y los avisos (ver
 * lib/activity-phrases.ts). text-patches.ts las hace pasar por acá en el lugar donde se dibujan. En los demás idiomas no cambia nada.
 */
import { Children, Fragment, cloneElement, createElement, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { isSpanish } from "./i18n";
import { notice, phrase, priority } from "./lib/activity-phrases";

type Props = { className?: string; children?: ReactNode };

/** Plane dibuja en `font-medium` lo que escribió la persona (nombres, estados, etiquetas): eso no se traduce. La palabra "link" es la excepción. */
const isValue = ({ type, props }: ReactElement<Props>) => /\bfont-medium\b/.test(props.className ?? "") && !(type === "a" && props.children === "link");

const walk = (node: ReactNode): ReactNode => {
  if (typeof node === "string") return phrase(node);
  if (Array.isArray(node)) return createElement(Fragment, null, ...Children.toArray(node).map(walk));
  if (!isValidElement<Props>(node) || (node.type !== Fragment && node.type !== "span" && node.type !== "a") || isValue(node)) return node;
  return cloneElement(node, undefined, walk(node.props.children));
};

/** Una frase del historial, con sus enlaces y nombres adentro. */
export const sayActivity = (node: ReactNode): ReactNode => (isSpanish() ? walk(node) : node);

export const sayPriority = <T,>(value: T): T => (typeof value === "string" && isSpanish() ? (priority(value) as T) : value);

// ---- Avisos: quién, qué hizo, "to", con qué ----
export const noticeAction = (field: string | undefined, verb: string | undefined, action: ReactNode): ReactNode => {
  if (!isSpanish()) return action;
  if (field === "attachment") return verb === "deleted" ? "quitó un archivo" : "adjuntó un archivo";
  if (field === "mention") return "te mencionó";
  return typeof action === "string" ? notice(action) : action;
};

const LINKS: Record<string, string> = { attachment: "en ", relates_to: "", mention: "en " };
export const noticeLink = (field: string | undefined): string => (isSpanish() ? (LINKS[field ?? ""] ?? "a ") : "to ");

export const noticeValue = (field: string | undefined, value: ReactNode): ReactNode => {
  if (!isSpanish()) return value;
  if (field === "None") return "te asignó la tarea";
  if (field === "attachment") return "la tarea";
  return field === "priority" ? sayPriority(value) : value;
};
