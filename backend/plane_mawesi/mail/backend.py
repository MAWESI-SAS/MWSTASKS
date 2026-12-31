# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Pone el asunto de nuestras plantillas. Plane lo trae escrito en el código de cada tarea ("Your unique Plane login code…");
la plantilla lo manda en una etiqueta (`{% subject %}`) y acá pasa al correo. Si algo falla, el correo sale igual, con el
asunto de Plane: es peor no recibir el código para entrar."""
import html
import logging
import re

from django.core.mail.backends.smtp import EmailBackend as SmtpBackend

from plane_mawesi.mail.texts import TEXTS

# Correos que Plane manda solo como texto, sin plantilla que traiga el asunto: asunto de Plane → textos nuestros.
PLAIN = {"Your Export is ready": "export", "Email Notification from Plane": "test"}
SUBJECT = re.compile(r'<meta name="mawesi-subject" content="([^"]*)">\s*')
logger = logging.getLogger("plane.worker")


def _tidy(text):
    """Plane saca el texto plano del HTML y deja el sangrado de la plantilla."""
    return re.sub(r"\n{3,}", "\n\n", "\n".join(line.strip() for line in text.splitlines())).strip() + "\n"


def brand(message):
    if key := PLAIN.get(message.subject):
        message.subject = " / ".join(TEXTS[f"{key}.subject"])
        message.body = "\n\n".join(["MWSTASKS", *TEXTS[f"{key}.body"]]) + "\n"
        return
    alternatives = list(getattr(message, "alternatives", None) or [])
    found = next((m for content, kind in alternatives if kind == "text/html" and (m := SUBJECT.search(content))), None)
    if found:
        # Una línea: un salto en el asunto (p. ej. en el nombre de un proyecto) haría que Django rechace el correo.
        message.subject = " ".join(html.unescape(found[1]).split()) or message.subject
        message.alternatives = []
        for content, kind in alternatives:
            message.attach_alternative(SUBJECT.sub("", content), kind)
    message.body = _tidy(message.body)


class EmailBackend(SmtpBackend):
    def send_messages(self, email_messages):
        for message in email_messages or []:
            try:
                brand(message)
            except Exception:
                logger.exception("No se pudo poner el asunto propio de un correo: sale con el de Plane")
        return super().send_messages(email_messages)
