# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Textos de los correos: clave → (español, inglés). Los `{nombres}` los pone la plantilla. En español, de tú."""

TEXTS = {
    # Todos
    "footer.sent_to": ("Este correo se envió a {email}.", "This email was sent to {email}."),
    "footer.ignore": ("Si no lo esperabas, puedes ignorarlo.", "If you weren’t expecting it, you can ignore it."),
    "link": ("Si el botón no funciona, copia este enlace en el navegador:", "If the button doesn’t work, copy this link into your browser:"),
    # Código para entrar o para confirmar un correo nuevo (Plane usa la misma plantilla)
    "code.subject": ("Tu código de MWSTASKS es {code}", "Your MWSTASKS code is {code}"),
    "code.title": ("Tu código de MWSTASKS", "Your MWSTASKS code"),
    "code.body": ("Escríbelo en la pantalla que te lo pidió. Vence en 10 minutos.", "Enter it on the screen that asked for it. It expires in 10 minutes."),
    # Contraseña
    "password.subject": ("Cambia tu contraseña de MWSTASKS", "Reset your MWSTASKS password"),
    "password.body": ("Alguien pidió cambiar la contraseña de tu cuenta. Si fuiste tú, elige una nueva.", "Someone asked to reset the password of your account. If it was you, choose a new one."),
    "password.button": ("Elegir contraseña", "Choose a password"),
    "password.ignore": ("Si no fuiste tú, ignora este correo: tu contraseña sigue igual.", "If it wasn’t you, ignore this email: your password stays the same."),
    # Invitaciones
    "invite.title": ("{who} te invitó a {place}", "{who} invited you to {place}"),
    "invite.title_anon": ("Te invitaron a {place}", "You’re invited to {place}"),
    "invite.subject": ("{title} en MWSTASKS", "{title} on MWSTASKS"),
    "invite.workspace": ("Acepta la invitación para ver sus proyectos y sus tareas.", "Accept the invitation to see its projects and tasks."),
    "invite.project": ("Acepta la invitación para ver sus tareas y trabajar en ellas.", "Accept the invitation to see its tasks and work on them."),
    "invite.button": ("Aceptar la invitación", "Accept the invitation"),
    "added.title": ("{who} te agregó al proyecto {place}", "{who} added you to the project {place}"),
    "added.title_anon": ("Te agregaron al proyecto {place}", "You were added to the project {place}"),
    "added.body": ("Ya puedes ver sus tareas y trabajar en ellas. Está en {workspace}.", "You can already see its tasks and work on them. It’s in {workspace}."),
    "added.button": ("Abrir el proyecto", "Open the project"),
    # Cuenta
    "email.subject": ("Cambió el correo de tu cuenta de MWSTASKS", "The email of your MWSTASKS account changed"),
    "email.body": ("Desde ahora entras con {email}.", "From now on, sign in with {email}."),
    "email.ignore": ("Si no hiciste este cambio, avisa a quien administra MWSTASKS.", "If you didn’t make this change, tell whoever manages MWSTASKS."),
    "active.subject": ("Tu cuenta de MWSTASKS está activa otra vez", "Your MWSTASKS account is active again"),
    "active.body": ("Ya puedes entrar y seguir con tus tareas.", "You can sign in and get back to your tasks."),
    "active.button": ("Ir a MWSTASKS", "Go to MWSTASKS"),
    "inactive.subject": ("Tu cuenta de MWSTASKS quedó desactivada", "Your MWSTASKS account was deactivated"),
    "inactive.body": ("Tus tareas y comentarios siguen en sus proyectos. Si quieres volver, entra de nuevo.", "Your tasks and comments stay in their projects. If you want to come back, sign in again."),
    "inactive.button": ("Volver a entrar", "Sign in again"),
    # Administración
    "webhook.subject": ("Se desactivó un webhook de MWSTASKS", "A MWSTASKS webhook was deactivated"),
    "webhook.body": ("Falló varias veces seguidas. Revisa la dirección de destino y vuelve a activarlo.", "It failed several times in a row. Check the destination address and turn it on again."),
    "webhook.button": ("Ver el webhook", "View the webhook"),
    "export.subject": ("Tu exportación de MWSTASKS está lista", "Your MWSTASKS export is ready"),
    "export.body": ("El archivo CSV va adjunto. Se abre con Excel o con cualquier hoja de cálculo.", "The CSV file is attached. It opens in Excel or any spreadsheet."),
    "test.subject": ("Correo de prueba de MWSTASKS", "MWSTASKS test email"),
    "test.body": ("Si lees esto, el envío de correos funciona.", "If you can read this, email delivery works."),
    # Cambios en una tarea
    "task.commented": ("{who} comentó", "{who} commented"),
    "task.changed": ("{who} hizo cambios", "{who} made changes"),
    "task.both": ("{who} comentó e hizo cambios", "{who} commented and made changes"),
    "task.commented_many": ("{who} comentaron", "{who} commented"),
    "task.changed_many": ("{who} hicieron cambios", "{who} made changes"),
    "task.both_many": ("{who} comentaron o hicieron cambios", "{who} commented or made changes"),
    "task.and": ("{first} y {last}", "{first} and {last}"),
    "task.others": ("{first} y {n} más", "{first} and {n} others"),
    "task.someone": ("Alguien", "Someone"),
    "task.button": ("Abrir la tarea", "Open the task"),
    "task.why": ("Te llega porque sigues esta tarea.", "You got this because you follow this task."),
    "task.preferences": ("Elegir qué avisos recibo", "Choose which notifications I get"),
    "task.image": ("[imagen]", "[image]"),
}

# Campo del historial de Plane → nombre. Uno que no esté sale con su nombre de Plane, sin guiones bajos.
FIELDS = {
    "name": ("Título", "Title"),
    "description": ("Descripción", "Description"),
    "state": ("Estado", "State"),
    "priority": ("Prioridad", "Priority"),
    "assignees": ("Responsables", "Assignees"),
    "labels": ("Etiquetas", "Labels"),
    "start_date": ("Inicio", "Start date"),
    "target_date": ("Vencimiento", "Due date"),
    "parent": ("Tarea principal", "Parent task"),
    "attachment": ("Archivo", "File"),
    "link": ("Enlace", "Link"),
    "cycles": ("Ciclo", "Cycle"),
    "modules": ("Lista", "List"),
    "estimate": ("Estimación", "Estimate"),
    "blocking": ("Bloquea a", "Blocking"),
    "blocked_by": ("Bloqueada por", "Blocked by"),
    "duplicate": ("Duplicada de", "Duplicate of"),
    "relates_to": ("Relacionada con", "Related to"),
    "archived_at": ("Archivo de tareas", "Archive"),
    "worklog": ("Horas", "Time"),
}
PRIORITIES = {"urgent": ("Urgente", "Urgent"), "high": ("Alta", "High"), "medium": ("Media", "Medium"), "low": ("Baja", "Low"), "none": ("Ninguna", "None")}
CHANGED = ("se modificó", "changed")
REMOVED = ("se quitó {}", "removed {}")
MONTHS = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
MONTHS_EN = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
