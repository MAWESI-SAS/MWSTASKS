# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Etiquetas `{% load mawesi_mail %}` de las plantillas de correo. Lo que devuelven se escapa como cualquier variable."""
import re

from bs4 import BeautifulSoup
from django import template
from django.utils.html import conditional_escape, format_html
from django.utils.safestring import mark_safe

from plane_mawesi.mail import texts

register = template.Library()
MAX_COMMENT, MAX_VALUE = 1500, 200
# Una sola cosa que cambia de un valor a otro. En los demás campos se agregan y se quitan valores.
SINGLE = {"name", "state", "priority", "start_date", "target_date", "parent", "estimate"}
KEY = "_mawesi_mail_language"


def language_of(email):
    """0 español, 1 inglés: el idioma del perfil. Sin perfil, o si algo falla, español: un correo nunca se pierde por esto."""
    try:
        from plane.db.models import Profile

        value = Profile.objects.filter(user__email__iexact=email).values_list("language", flat=True).first() if email else None
    except Exception:
        value = None
    return 0 if not value or value.lower().startswith("es") else 1


def _language(context):
    base = context.dicts[0]
    if KEY not in base:
        receiver = context.get("receiver")
        base[KEY] = language_of(context.get("email") or (receiver.get("email") if isinstance(receiver, dict) else None))
    return base[KEY]


def _text(index, key, **values):
    return texts.TEXTS[key][index].format(**values)


@register.simple_tag(takes_context=True)
def mail_language(context):
    return ("es", "en")[_language(context)]


@register.simple_tag(takes_context=True)
def t(context, key, language=None, **values):
    """Un texto de `texts.py`. `language="es"` o `"en"` lo fija (correos que no dicen a quién van)."""
    return _text({"es": 0, "en": 1}[language] if language else _language(context), key, **values)


@register.simple_tag
def subject(value):
    """El asunto. `backend.py` lo saca del HTML y lo pone en el correo."""
    return format_html('<meta name="mawesi-subject" content="{}">', value)


@register.filter
def initial(person):
    return (person.get("first_name") or person.get("last_name") or "·").strip()[:1].upper()


@register.filter
def lines(text):
    """Como `linebreaksbr`, pero deja el salto: Plane hace el texto plano quitando las etiquetas, y pegaría los renglones."""
    return mark_safe(conditional_escape(text).replace("\n", "<br>\n"))


@register.simple_tag(takes_context=True)
def person_name(context, person):
    name = " ".join(filter(None, [person.get("first_name"), person.get("last_name")])).strip()
    return name or _text(_language(context), "task.someone")


@register.simple_tag(takes_context=True)
def headline(context, data, comments):
    """"Ana comentó", "Ana y Luis hicieron cambios", "Ana y 3 más comentaron o hicieron cambios"."""
    index = _language(context)
    names = list(dict.fromkeys(person_name(context, item["actor_detail"]) for item in [*comments, *data]))
    if len(names) > 2:
        who = _text(index, "task.others", first=names[0], n=len(names) - 1)
    elif len(names) == 2:
        who = _text(index, "task.and", first=names[0], last=names[1])
    else:
        who = names[0] if names else _text(index, "task.someone")
    what = "both" if data and comments else "commented" if comments else "changed"
    return _text(index, f"task.{what}{'_many' if len(names) > 1 else ''}", who=who)


def _names(ids):
    """{id: nombre} de las personas mencionadas. Si falla, sin nombres: el correo sale igual."""
    try:
        from plane.db.models import User

        return {str(pk): name for pk, name in User.objects.filter(pk__in=ids).values_list("pk", "display_name")} if ids else {}
    except Exception:
        return {}


@register.simple_tag(takes_context=True)
def comment_text(context, value):
    """El comentario sin formato, con sus párrafos y sus viñetas."""
    soup = BeautifulSoup(value or "", "html.parser")
    for image in soup.find_all(["img", "image-component"]):
        image.replace_with(_text(_language(context), "task.image"))
    # El editor guarda la mención sin texto, solo con el id. Plane pone el nombre en unos avisos y en los comentarios no.
    mentions = soup.find_all("mention-component")
    names = _names({mention.get("entity_identifier") for mention in mentions} - {None})
    for mention in mentions:
        mention.replace_with(f"@{names.get(mention.get('entity_identifier')) or _text(_language(context), 'task.someone')}")
    for item in soup.find_all("li"):
        item.insert(0, "• ")
    for block in soup.find_all(["br", "p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "blockquote", "tr"]):
        block.insert_after("\n")
    lines = (re.sub(r"[ \t\xa0]+", " ", line).strip() for line in soup.get_text().splitlines())
    text = "\n".join(line for line in lines if line and line != "•").replace("•\n", "• ")
    return text if len(text) <= MAX_COMMENT else text[:MAX_COMMENT].rstrip() + "…"


def _value(index, field, value):
    if field == "priority":
        return texts.PRIORITIES[value][index] if value in texts.PRIORITIES else value
    if field == "attachment":  # la clave del archivo: <workspace>/<32 hexadecimales>-<nombre>
        return re.sub(r"^[0-9a-f]{32}-", "", value.rsplit("/", 1)[-1])
    if field in ("start_date", "target_date") and (d := re.match(r"(\d{4})-(\d\d)-(\d\d)", value)):
        month = (texts.MONTHS, texts.MONTHS_EN)[index][int(d[2]) - 1]
        return f"{int(d[3])} {month} {d[1]}"
    return value if len(value) <= MAX_VALUE else value[:MAX_VALUE].rstrip() + "…"


def _changes(index, fields):
    """Los cambios de una persona, por campo: `{label, old, new, removed}`. Plane manda
    `{campo: {old_value: […], new_value: […]}}`, con "None" donde no hay valor."""
    rows = []
    for field, values in fields.items():
        if not isinstance(values, dict):
            continue
        field = "estimate" if field.startswith("estimate") else field
        old, new = ([_value(index, field, v) for v in values.get(key) or [] if v and v != "None"] for key in ("old_value", "new_value"))
        row = {"label": texts.FIELDS[field][index] if field in texts.FIELDS else field.replace("_", " ").capitalize(), "old": "", "removed": ""}
        if field == "description" or not (old or new):
            row["new"] = texts.CHANGED[index]
        elif field in SINGLE and new:
            row["old"], row["new"] = old[0] if old else "", new[-1]
        else:
            row["new"], row["removed"] = ", ".join(new), texts.REMOVED[index].format(", ".join(old)) if old else ""
        rows.append(row)
    return rows


@register.simple_tag(takes_context=True)
def by_person(context, data, comments):
    """Todo lo de cada persona junto: Plane manda los comentarios y los cambios en dos listas."""
    index, people = _language(context), {}

    def block(person):
        key = tuple(person.get(k) for k in ("first_name", "last_name", "avatar_url"))
        return people.setdefault(key, {"person": person, "comments": [], "rows": []})

    for comment in comments:
        block(comment["actor_detail"])["comments"] += comment["actor_comments"].get("new_value") or []
    for update in data:
        block(update["actor_detail"])["rows"] += _changes(index, update["changes"])
    return list(people.values())
