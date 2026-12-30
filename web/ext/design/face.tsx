/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Cara de una persona o de un empleado AI. Se distinguen por la forma además del color: redonda o cuadrada.
 */
import { getFileURL } from "../plane";

type Props = { name: string; avatar: string | null | undefined; ai: boolean };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export const Face = ({ name, avatar, ai }: Props) => (
  <span className="mw-face" data-ai={ai || undefined} aria-hidden="true">
    {avatar ? <img src={getFileURL(avatar)} alt="" loading="lazy" /> : initials(name)}
  </span>
);
