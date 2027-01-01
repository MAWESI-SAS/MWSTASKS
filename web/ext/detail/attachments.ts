/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Qué adjuntos se pueden ver sin descargarlos. Sin React, para poder probarlo solo.
 */
export type TFile = { attributes: { name: string; type?: string } };

/** Formatos que el navegador dibuja. Sin SVG (puede traer código) ni HEIC (Chrome y Firefox no lo leen). */
const NAME = /\.(avif|gif|jpe?g|png|webp)$/i;
const TYPE = /^image\/(avif|gif|jpe?g|png|webp)$/i;

export const isImage = (file: TFile | undefined): boolean => !!file && (TYPE.test(file.attributes.type ?? "") || NAME.test(file.attributes.name ?? ""));

export const isPdf = (file: TFile): boolean => file.attributes.type === "application/pdf" || /\.pdf$/i.test(file.attributes.name ?? "");

/** Primero las imágenes y después los demás archivos, cada grupo en el orden en que vino. */
export const imagesFirst = (ids: string[], byId: (id: string) => TFile | undefined): string[] => {
  const images = ids.filter((id) => isImage(byId(id)));
  return images.length ? [...images, ...ids.filter((id) => !isImage(byId(id)))] : ids;
};
