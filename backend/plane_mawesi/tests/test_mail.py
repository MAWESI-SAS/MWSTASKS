# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Los correos salen con la marca de MWSTASKS y en el idioma de quien los recibe. Ver mail/__init__.py.

Las tareas de Plane que envían correos se tragan cualquier error: una plantilla rota no da un fallo, da un código para
entrar que no llega. Por eso acá se corre cada tarea de Plane de verdad y se mira el correo que sale."""
import io
import re
from pathlib import Path

import pytest
from django.conf import settings as django_settings
from django.core.mail import EmailMultiAlternatives
from django.core.management import call_command
from django.template.loader import get_template

from plane.bgtasks.analytic_plot_export import send_export_email
from plane.bgtasks.email_notification_task import send_email_notification
from plane.bgtasks.forgot_password_task import forgot_password
from plane.bgtasks.magic_link_code_task import magic_link
from plane.bgtasks.project_add_user_email_task import project_add_user_email
from plane.bgtasks.project_invitation_task import project_invitation
from plane.bgtasks.user_activation_email_task import user_activation_email
from plane.bgtasks.user_deactivation_email_task import user_deactivation_email
from plane.bgtasks.user_email_update_task import send_email_update_confirmation, send_email_update_magic_code
from plane.bgtasks.webhook_task import send_webhook_deactivation_email
from plane.bgtasks.workspace_invitation_task import workspace_invitation
from plane.db.models import Profile, ProjectMember, ProjectMemberInvite, Webhook, WorkspaceMemberInvite
from plane.settings.redis import redis_instance

from plane_mawesi.mail import BACKEND, DIR
from plane_mawesi.mail.backend import EmailBackend, brand
from plane_mawesi.tests.conftest import MEMBER

CODE = Path("/code")
PLANE = CODE / "templates" / "emails"
SITE = "http://localhost"

# Datos que Plane le pasa a cada plantilla. Si una versión nueva cambia uno, hay que mirar la nuestra.
CONTEXT = {
    "auth/forgot_password.html": {"email", "forgot_password_url"},
    "auth/magic_signin.html": {"code", "email"},
    "exports/analytics.html": set(),
    "invitations/project_invitation.html": {"current_site", "first_name", "invitation_url", "mirror", "project_name", "unsubscribe"},
    "invitations/workspace_invitation.html": {"abs_url", "email", "first_name", "workspace_name"},
    "notifications/project_addition.html": {"email", "inviter_first_name", "project_name", "project_url", "workspace_name"},
    "notifications/webhook-deactivate.html": {"email", "message", "webhook_url"},
    "test_email.html": set(),
    "user/email_updated.html": {"email"},
    "user/user_activation.html": {"email", "profile_url"},
    "user/user_deactivation.html": {"email", "login_url"},
}


@pytest.fixture
def outbox(monkeypatch, settings):
    """El backend de producción, sin la conexión: guarda lo que le llega a SMTP."""
    settings.EMAIL_BACKEND = BACKEND
    settings.TEMPLATES = [{**django_settings.TEMPLATES[0], "OPTIONS": {**django_settings.TEMPLATES[0]["OPTIONS"], "string_if_invalid": "¡FALTA %s!"}}]
    sent = []
    monkeypatch.setattr(EmailBackend.__mro__[1], "send_messages", lambda self, messages: sent.extend(messages) or len(messages))
    return sent


@pytest.fixture
def ana(member_factory):
    """Recibe los correos en español."""
    user, _ = member_factory("ana@example.com", MEMBER)
    Profile.objects.update_or_create(user=user, defaults={"language": "es"})
    return user


@pytest.fixture
def john(member_factory):
    user, _ = member_factory("john@example.com", MEMBER)
    Profile.objects.update_or_create(user=user, defaults={"language": "en"})
    return user


def only(outbox):
    assert len(outbox) == 1, "la tarea de Plane falló y se tragó el error, o mandó más de un correo"
    mail = outbox.pop()
    page = mail.alternatives[0][0] if mail.alternatives else ""  # la exportación sale solo como texto
    for part in (mail.subject, mail.body, page):
        assert not re.search(r"(?i)\bplane\b|plane\.so|plane-marketing", part), "todavía dice Plane"
        assert "¡FALTA" not in part and "{%" not in part and "{{" not in part
    assert "mawesi-subject" not in page and "<img" not in page
    assert "\n" not in mail.subject and "MWSTASKS" in mail.body
    return mail, page


@pytest.mark.django_db
class TestCadaCorreoDePlane:
    def test_codigo_para_entrar(self, outbox, ana, john):
        magic_link(ana.email, "key", "123456")
        mail, page = only(outbox)
        assert mail.subject == "Tu código de MWSTASKS es 123456" and "123456" in mail.body and 'lang="es"' in page
        magic_link(john.email, "key", "123456")
        mail, page = only(outbox)
        assert mail.subject == "Your MWSTASKS code is 123456" and 'lang="en"' in page

    def test_sin_perfil_en_espanol(self, outbox):
        magic_link("nadie@example.com", "key", "123456")
        assert only(outbox)[0].subject == "Tu código de MWSTASKS es 123456"

    def test_contrasena(self, outbox, ana):
        forgot_password("Ana", ana.email, "uid", "tok", SITE)
        mail, page = only(outbox)
        assert mail.subject == "Cambia tu contraseña de MWSTASKS"
        link = re.search(r'href="([^"]+)"', page)[1]
        assert "uid" in link and "tok" in link and link.replace("&amp;", "&") in mail.body

    def test_invitaciones(self, outbox, workspace, project, create_user):
        create_user.first_name = "Vega <b>"
        create_user.save()
        i = WorkspaceMemberInvite.objects.create(workspace=workspace, email="x@example.com", token="t")
        workspace_invitation(i.email, workspace.id, i.token, SITE, create_user.email)
        mail, page = only(outbox)
        assert mail.subject == f"Vega <b> te invitó a {workspace.name} en MWSTASKS" and "Vega &lt;b&gt;" in page and "Vega <b>" not in page
        assert SITE in re.search(r'href="([^"]+)"', page)[1]
        i = ProjectMemberInvite.objects.create(project=project, workspace=workspace, email="x@example.com", token="t")
        project_invitation(i.email, project.id, i.token, SITE, create_user.email)
        assert only(outbox)[0].subject == f"Vega <b> te invitó a {project.name} en MWSTASKS"

    def test_te_agregaron_a_un_proyecto(self, outbox, project, ana, create_user):
        create_user.first_name = ""
        create_user.save()
        project_add_user_email(SITE, ProjectMember.objects.get(member=ana, project=project).id, create_user.id)
        mail, page = only(outbox)
        assert mail.subject == f"Te agregaron al proyecto {project.name} en MWSTASKS" and str(project.id) in page

    def test_cuenta(self, outbox, ana):
        send_email_update_magic_code(ana.email, "654321")
        assert only(outbox)[0].subject == "Tu código de MWSTASKS es 654321"
        send_email_update_confirmation(ana.email)
        assert only(outbox)[0].subject == "Cambió el correo de tu cuenta de MWSTASKS"
        user_activation_email(SITE, ana.id)
        assert only(outbox)[0].subject == "Tu cuenta de MWSTASKS está activa otra vez"
        user_deactivation_email(SITE, ana.id)
        assert only(outbox)[0].subject == "Tu cuenta de MWSTASKS quedó desactivada"

    def test_webhook_y_exportacion(self, outbox, workspace, ana):
        hook = Webhook.objects.create(workspace=workspace, url="https://example.com/x")
        send_webhook_deactivation_email(webhook_id=hook.id, receiver_id=ana.id, current_site=SITE, reason="x")
        assert only(outbox)[0].subject == "Se desactivó un webhook de MWSTASKS"
        send_export_email(ana.email, workspace.slug, io.StringIO("a,b\n1,2\n"), [["a", "b"], ["1", "2"]])
        mail, _ = only(outbox)
        assert mail.subject == "Tu exportación de MWSTASKS está lista / Your MWSTASKS export is ready" and len(mail.attachments) == 1
        assert "El archivo CSV va adjunto." in mail.body and "The CSV file is attached." in mail.body

    def test_prueba_por_comando(self, outbox, ana):
        call_command("test_email", ana.email)
        assert only(outbox)[0].subject == "Correo de prueba de MWSTASKS / MWSTASKS test email"

    def test_prueba_desde_la_administracion(self, outbox, ana):
        """Esa pantalla manda un texto escrito en el código de Plane, sin plantilla."""
        source = (CODE / "plane/license/api/views/configuration.py").read_text(encoding="utf-8")
        subject = re.search(r'subject = "([^"]+)"', source)[1]
        EmailMultiAlternatives(subject=subject, body="…sent from Plane application.", to=[ana.email]).send()
        mail, page = only(outbox)
        assert mail.subject == "Correo de prueba de MWSTASKS / MWSTASKS test email" and page == ""


def notice(actor, field, old=None, new=None, comment=None):
    """Lo que guarda Plane por cada aviso (`EmailNotificationLog.data`)."""
    activity = {"field": field, "old_value": str(old), "new_value": str(new), "activity_time": "2026-12-30T14:05:00Z"}
    if comment:
        activity["issue_comment"] = comment
    return {"actor_id": str(actor.id), "issue_activity": activity}


@pytest.mark.django_db
class TestCambiosEnUnaTarea:
    @pytest.fixture
    def send(self, outbox, issue):
        redis_instance().set(str(issue.id), SITE)

        def _send(receiver, rows):
            data = {}
            for row in rows:
                data.setdefault(row["actor_id"], []).append({"issue_activity": row["issue_activity"]})
            send_email_notification(issue_id=str(issue.id), notification_data=data, receiver_id=str(receiver.id), email_notification_ids=[str(issue.id)])
            return only(outbox)
        return _send

    def test_comentario(self, send, issue, ana, john):
        john.first_name, john.last_name = "John", "Doe"
        john.save()
        html = "<p>Hola <strong>Ana</strong></p><ul><li><p>uno</p></li><li>2 &lt; 3</li></ul><p>&nbsp;</p><image-component src='x'></image-component><script>x</script>"
        mail, page = send(ana, [notice(john, "comment", new=html)])
        code = f"{issue.project.identifier}-{issue.sequence_id}"
        assert mail.subject == f"{code} {issue.name}", "el asunto no cambia: así los avisos de una tarea quedan en el mismo hilo"
        assert mail.body.startswith("John Doe comentó: Hola Ana"), "lo primero que muestra la bandeja de entrada"
        # Dos veces: en la vista previa y en el cuerpo, que Plane arma quitando las etiquetas.
        assert mail.body.count("Hola Ana\n• uno\n• 2 < 3\n[imagen]") == 2
        assert "2 &lt; 3" in page and "<script" not in page
        assert f"/issues/{issue.id}" in mail.body and "/settings/account/notifications/" in page

    def test_estado_archivo_y_campos(self, send, ana, john):
        mail, _ = send(ana, [
            notice(john, "state", "In Progress", "In Review"), notice(john, "state", "In Review", "Done"),
            notice(john, "attachment", None, f"ws/{'a' * 32}-captura final.png"),
            notice(john, "priority", "none", "high"), notice(john, "target_date", None, "2026-12-30"),
            notice(john, "labels", "vieja", None), notice(john, "labels", None, "nueva"), notice(john, "assignees", "Ana", None),
            notice(john, "start_date", "2026-01-02", None), notice(john, "estimate_points", None, "5"),
            notice(john, "description", "<p>secreto largo</p>", "<p>otro</p>"), notice(john, "algo_nuevo", None, "valor"),
        ])
        text = re.sub(r"\s+", " ", mail.body)
        assert text.startswith("john hizo cambios")
        for row in ("Estado: In Progress → Done", "Archivo: captura final.png", "Prioridad: Ninguna → Alta", "Vencimiento: 30 dic 2026",
                    "Etiquetas: nueva, se quitó vieja", "Responsables: se quitó Ana", "Inicio: se quitó 2 ene 2026", "Estimación: 5", "Descripción: se modificó", "Algo nuevo: valor"):
            assert row in text, row
        assert "None" not in text and "secreto" not in text

    def test_varias_personas_y_en_ingles(self, send, ana, john, create_user):
        mail, page = send(john, [notice(ana, "comment", new="<p>ok</p>"), notice(create_user, "state", "A", "B")])
        assert re.search(r"ana and .+ commented or made changes\.", mail.body) and "State:" in mail.body and 'lang="en"' in page
        assert "You got this because you follow this task." in re.sub(r"\s+", " ", mail.body)

    def test_las_menciones_llevan_el_nombre(self, send, ana, john):
        """El editor guarda la mención como una etiqueta sin texto: solo el id de la persona."""
        tag = f'<mention-component id="x" entity_identifier="{ana.id}" entity_name="user_mention"></mention-component>'
        for field in ("comment", "mention"):
            mail, _ = send(ana, [notice(john, field, new=f"<p>Hola {tag}, ¿lo ves?</p>")])
            assert ana.display_name and mail.body.count(f"Hola @{ana.display_name}, ¿lo ves?") == 2, field
        for gone in ("00000000-0000-0000-0000-000000000000", "roto"):  # un dato malo no puede dejar sin correo
            mail, _ = send(ana, [notice(john, "comment", new=f"<p>Hola {tag.replace(str(ana.id), gone)}</p>")])
            assert "Hola @Alguien" in mail.body

    def test_lo_de_una_persona_va_junto(self, send, ana, john):
        _, page = send(ana, [notice(john, "comment", new="<p>ok</p>"), notice(john, "state", "A", "B")])
        assert page.count(">john</strong>") == 1 and "Estado:" in page and "john comentó e hizo cambios" in page

    def test_un_comentario_enorme_se_corta(self, send, ana, john):
        mail, _ = send(ana, [notice(john, "comment", new="<p>" + "a" * 5000 + "</p>")])
        assert "a" * 1500 + "…" in mail.body and "a" * 1501 not in mail.body


class TestContratoConPlane:
    def test_una_plantilla_propia_por_cada_una_de_plane(self):
        names = lambda root: {str(p.relative_to(root)) for p in root.rglob("*.html")}  # noqa: E731
        assert names(PLANE) == names(DIR / "emails") == {*CONTEXT, "notifications/issue-updates.html"}

    def test_gana_la_nuestra(self):
        for name in CONTEXT:
            assert get_template(f"emails/{name}").origin.name == str(DIR / "emails" / name)

    @pytest.mark.parametrize("name", CONTEXT)
    def test_datos_de_cada_plantilla(self, name):
        assert set(re.findall(r"\{\{\s*(\w+)", (PLANE / name).read_text(encoding="utf-8"))) == CONTEXT[name]

    def test_datos_de_los_cambios_en_una_tarea(self):
        """Los que arma `send_email_notification`: `by_person` lee `data` y `comments`, y la plantilla el resto."""
        source = (CODE / "plane/bgtasks/email_notification_task.py").read_text(encoding="utf-8")
        context = source[source.index("context = {"):source.index("html_content = render_to_string")]
        for key in ("data", "issue", "receiver", "issue_url", "project_url", "project", "user_preference", "comments"):
            assert f'"{key}": ' in context, key
        for key in ("actor_comments", "actor_detail", "first_name", "last_name", "avatar_url", "changes"):
            assert f'"{key}": ' in source, key

    def test_todo_pasa_por_nuestro_backend(self):
        """El asunto se pone en `EMAIL_BACKEND`: si Plane eligiera otro en alguna tarea, saldría el suyo."""
        production = (CODE / "plane_mawesi" / "settings.py").read_text(encoding="utf-8")
        assert "from plane_mawesi.mail import BACKEND as EMAIL_BACKEND" in production
        for path in (CODE / "plane").rglob("*.py"):
            code = path.read_text(encoding="utf-8")
            if "get_connection(" in code and "tests" not in path.parts:
                assert "backend=" not in code, path


def test_si_algo_falla_el_correo_sale_igual(monkeypatch):
    sent = []
    monkeypatch.setattr("plane_mawesi.mail.backend.brand", lambda message: 1 / 0)
    monkeypatch.setattr(EmailBackend.__mro__[1], "send_messages", lambda self, messages: sent.extend(messages))
    EmailBackend().send_messages([EmailMultiAlternatives(subject="Original", body="x", to=["a@example.com"])])
    assert [m.subject for m in sent] == ["Original"]


def test_un_salto_de_linea_no_rompe_el_asunto():
    mail = EmailMultiAlternatives(subject="Original", body="x", to=["a@example.com"])
    mail.attach_alternative('<meta name="mawesi-subject" content="Uno\n&amp; dos&quot;">\n<p>x</p>', "text/html")
    brand(mail)
    assert mail.subject == 'Uno & dos"' and mail.alternatives[0][0] == "<p>x</p>"
