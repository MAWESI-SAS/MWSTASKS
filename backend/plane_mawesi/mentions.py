# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
""""@Nombre" en un comentario de un empleado AI se vuelve una mención de verdad.

Los empleados AI escriben por la API: su "@Ana Rojas" llega como texto, y Plane solo avisa (y "Te toca" solo muestra) las
menciones que arma su editor. Regla: se convierte si el nombre corresponde a una sola persona del proyecto. Ante la duda el
texto queda como está: avisarle a quien no era es peor que no avisar.

- El nombre puede ir entero ("Ana Rojas Gil"), en parte ("Ana Rojas", "Ana") o como lo muestra Plane ("ana.rojas"), con o
  sin tildes y mayúsculas.
- Los empleados AI cuentan para la duda, pero no se convierten: mencionar a uno no le avisa a nadie.
- No se toca lo que ya es una mención, ni el código ni los enlaces.
"""
import re
import unicodedata
import uuid
from html import escape
from functools import lru_cache
from typing import Iterable, NamedTuple, Optional

TAG = re.compile(r"(<[^<>]*>)")
# El texto de estas etiquetas no se mira.
CLOSED = {"a", "code", "pre", "mention-component"}
# "@" que empieza una palabra: no la de un correo ni la de una dirección web.
AT = re.compile(r"(?<![\w@./+-])@(?=\w)")
HANDLE = re.compile(r"\w+(?:[._+-]\w+)*")
WORD = re.compile(r"[^\W\d_]+(?:['’-][^\W\d_]+)*")
MAX_WORDS = 6
MAX_NAME = 200  # letras que se miran después de la "@"


class Member(NamedTuple):
    id: str
    name: str
    handle: str  # cómo lo muestra Plane (`display_name`)
    is_ai: bool


@lru_cache(maxsize=4096)
def fold(text: str) -> str:
    """Sin tildes ni mayúsculas."""
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).casefold()


def _inside(words: list, name: list) -> bool:
    """`words` está en `name` en el mismo orden y empieza igual: "Ana Gil" es "Ana Rojas Gil"; "Gil" no."""
    rest = iter(name)
    return words[:1] == name[:1] and all(w in rest for w in words)


def _words(text: str) -> list:
    """Las palabras seguidas con las que empieza `text`, separadas por un solo espacio."""
    out, at = [], 0
    while len(out) < MAX_WORDS and (m := WORD.match(text, at)):
        out.append(m)
        if text[m.end():m.end() + 1] not in (" ", "\xa0"):
            break
        at = m.end() + 1
    return out


def who(text: str, members: Iterable[Member]) -> Optional[tuple]:
    """(miembro, letras que ocupa) de quien nombra `text`, que es lo que sigue a la "@". None si no es una sola persona."""
    members = list(members)
    handle = HANDLE.match(text)
    if handle and not WORD.fullmatch(handle[0]):  # "ana.rojas", "ana2": solo como lo muestra Plane
        found = [m for m in members if fold(m.handle) == fold(handle[0])]
        return (found[0], handle.end()) if len(found) == 1 and not found[0].is_ai else None
    words = _words(text)
    folded = [fold(w[0]) for w in words]
    for n in range(len(words), 0, -1):
        found = [m for m in members if _inside(folded[:n], fold(m.name).split()) or (n == 1 and fold(m.handle) == folded[0])]
        if not found:
            continue
        whole = len(found) == 1 and n >= len(found[0].name.split())
        # "Ana Pérez" cuando en el proyecto solo está Ana Rojas: es otra Ana.
        other = n < len(words) and words[n][0][0].isupper() and not whole
        return (found[0], words[n - 1].end()) if len(found) == 1 and not found[0].is_ai and not other else None
    return None


def _tag(member: Member) -> str:
    # Como la guarda el editor de Plane.
    return f'<mention-component id="{uuid.uuid4()}" entity_identifier="{escape(member.id)}" entity_name="user_mention"></mention-component>'


def link(html: str, members: Iterable[Member]) -> str:
    """`html` con cada "@Nombre" que corresponde a una sola persona vuelto mención. Lo demás queda letra por letra igual."""
    members, out, skip = list(members), [], []
    for part in TAG.split(html):
        if part.startswith("<"):
            name = re.match(r"</?\s*([\w-]+)", part)
            if name and name[1].lower() in CLOSED and not part.endswith("/>"):
                if part.startswith("</"):
                    skip = skip[:-1]
                else:
                    skip.append(name[1])
        elif not skip and "@" in part:
            done, at = [], 0
            while m := AT.search(part, at):
                found = who(part[m.end():m.end() + MAX_NAME], members)
                end = m.end() + (found[1] if found else 0)
                done += [part[at:m.start()], _tag(found[0]) if found else part[m.start():end]]
                at = end
            part = "".join([*done, part[at:]])
        out.append(part)
    return "".join(out)
