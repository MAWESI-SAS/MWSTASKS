"""E2E de "Te toca": la lista por grupos, leer el comentario entero, responder, aprobar, devolver, cambiar la fecha y tomar
una sin dueño, con su "Deshacer"; la imagen y el PDF de la entrega a la vista; las teclas A y D; aprobar varias marcadas;
qué pasa si la tarea cambió o el servidor la frena; lo viejo aparte; el contador de la
banda del diseño nuevo; y el celular.

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/waiting.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>) y Docker: las otras personas se cargan en la api.
"""
import base64, json, os, re, subprocess, sys, time
import struct, zlib
from playwright.sync_api import expect, sync_playwright

BASE, OUT = "http://localhost:8088", sys.argv[1]
WS = f"mawesi-qa-{os.environ['RUN']}"
API_CONTAINER = os.environ.get("API_CONTAINER", "plane-mawesi-full-api-1")
IDENT = "T" + str(int(time.time()))[-5:]
API = """async ([method, url, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1]
    || (await (await fetch('/auth/get-csrf-token/', {credentials: 'include'})).json()).csrf_token;
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
}"""
SEED = """
import datetime as dt, json
from django.utils import timezone
from plane.db.models import APIToken, Issue, IssueAssignee, IssueComment, Project, ProjectMember, State, User, Workspace, WorkspaceMember
from plane_mawesi.agents import TOKEN_LABEL
ws = Workspace.objects.get(slug="{ws}"); project = Project.objects.get(workspace=ws, identifier="{ident}")
me = User.objects.get(email="qa@mawesi.local")
def person(email, name, ai=False):
    u, _ = User.objects.get_or_create(email=email, defaults=dict(username=email, first_name=name, display_name=name))
    WorkspaceMember.objects.get_or_create(workspace=ws, member=u, defaults=dict(role=15))
    ProjectMember.objects.get_or_create(workspace=ws, project=project, member=u, defaults=dict(role=15))
    if ai: APIToken.objects.get_or_create(user=u, workspace=ws, label=TOKEN_LABEL)
    return u
code, docs, ana = person("codigo.ai@mawesi.local", "Vega Código", True), person("docs.ai@mawesi.local", "Lira Documentos", True), person("ana@mawesi.local", "Ana Rojas")
states = dict(State.objects.filter(project=project).values_list("name", "id"))
at = '<mention-component id="1" entity_identifier="%s" entity_name="user_mention"></mention-component>' % me.id
def task(name, state, who, html=None, days=0, mine=True, due=None):
    i = Issue.objects.create(name=name, project=project, workspace=ws, state_id=states[state], target_date=due)
    if mine: IssueAssignee.objects.create(issue=i, assignee=me, project=project, workspace=ws)
    if html:
        c = IssueComment.objects.create(issue=i, project=project, workspace=ws, actor=who, comment_html=html)
        IssueComment.objects.filter(pk=c.pk).update(created_at=timezone.now() - dt.timedelta(days=days))
    return i.sequence_id
table = '<table><tbody><tr><th colspan="1" rowspan="1"><p>Proveedores</p></th><th colspan="1" rowspan="1"><p>Antes</p></th><th colspan="1" rowspan="1"><p>Ahora</p></th></tr>' + "".join(
    '<tr>' + "".join('<td colspan="1" rowspan="1"><p>%s</p></td>' % v for v in row) + '</tr>' for row in (("1", "2 s", "0,2 s"), ("50", "21 s", "0,9 s"), ("400", "74 s", "3 s"))) + '</tbody></table>'
ago = lambda n: timezone.localdate() - dt.timedelta(days=n)
print("SEED" + json.dumps(dict(
    ask=task("Permisos por bodega en la consulta de órdenes", "In Progress", ana, "<p>" + at + " ¿el jefe de bodega puede ver las órdenes de otras bodegas, o solo las suyas?</p><p>Con eso termino la pantalla hoy.</p>"),
    ask2=task("Avisar cuando un contrato vence en 30 días", "Todo", code, "<p>" + at + " necesito saber a quién le llega el aviso: ¿a quien creó el contrato o a todo el equipo de compras?</p><p>Dejé las dos opciones preparadas. No avanzo hasta tener tu respuesta.</p>", 1),
    ok=task("El reporte de pagos tarda más de un minuto", "In Review", code, "<p>Listo. El reporte pasó de <strong>74 segundos a 3 segundos</strong> con los datos del último año.</p>" + table + "<p>La causa era una consulta que se repetía por cada proveedor. Los totales son iguales a los de antes.</p>", 1),
    back=task("Guía de ingreso para proveedores nuevos", "In Review", docs, "<p>La guía quedó en la wiki, con 6 pasos y una captura por paso.</p><p>Falta un dato que no encontré: el horario de atención de compras. Lo dejé marcado en el paso 5.</p>", 3),
    due=task("Validar el NIT antes de crear el proveedor", "Todo", None, due=ago(2)),
    old=task("Validar los filtros guardados en el reporte de horas", "In Review", code, "<p>Probé los 8 filtros guardados.</p>", 41),
    many=[task("Entrega %d para aprobar junta" % n, "In Review", code, "<p>Lista la entrega %d.</p>" % n + ("<p>Cada punto del pedido, con lo que se probó y lo que quedó igual que antes.</p>" * 24 if n == 4 else ""), 2) for n in range(1, 6)],
    free=task("Mostrar el saldo pendiente por proveedor", "In Review", code, "<p>El saldo aparece en la ficha y en la lista. Se actualiza al registrar un pago.</p>", 4, mine=False),
    free2=task("Exportar las horas del mes a Excel", "In Review", docs, "<p>Comparé la exportación con el reporte en pantalla: 212 filas y el mismo total de horas.</p>", 6, mine=False))))
"""
def png(w=900, h=420, rgb=(143, 102, 220)):
    """Una imagen de verdad, sin librerías: un color liso."""
    part = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    rows = (b"\0" + bytes(rgb) * w) * h
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(rows)) + part(b"IEND", b"")


def pdf(text="Prueba de la entrega"):
    """Un PDF de una hoja, con su tabla de referencias bien armada."""
    page = f"BT /F1 28 Tf 72 700 Td ({text}) Tj ET".encode()
    objs = [b"<</Type/Catalog/Pages 2 0 R>>", b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
            b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>",
            b"<</Length %d>>stream\n%s\nendstream" % (len(page), page), b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"]
    out, at = b"%PDF-1.4\n", []
    for n, o in enumerate(objs, 1):
        at.append(len(out)); out += b"%d 0 obj%s\nendobj\n" % (n, o)
    xref = len(out)
    return out + b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % a for a in at) + b"trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % xref


# Sube un archivo por la API como lo hace la pantalla de Plane: pide el permiso, lo manda al almacenamiento y lo confirma.
UPLOAD = """async ([url, name, type, b64]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || (await (await fetch('/auth/get-csrf-token/', {credentials: 'include'})).json()).csrf_token;
  const send = (method, to, body) => fetch(to, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: JSON.stringify(body) });
  const file = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type });
  const { upload_data: to, asset_id: id } = await (await send('POST', url, { name, type, size: file.size })).json();
  const form = new FormData();
  Object.entries(to.fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', file);
  const sent = await fetch(to.url, { method: 'POST', body: form });
  return [sent.status, (await send('PATCH', url + id + '/', {})).status];
}"""
checks = {}


def ok(name, check):
    """Corre `check` (expect de Playwright, o algo que devuelve verdadero o falso) y lo anota sin cortar la prueba."""
    try:
        checks[name] = check() is not False
    except Exception as e:
        checks[name] = False
        print(name, str(e)[:400])


def soon(check, seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        if check():
            return True
        time.sleep(0.4)
    return False


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    cx = b.new_context(viewport={"width": 1440, "height": 900}, locale="es-CO")
    pg = cx.new_page()
    errors = []
    pg.on("pageerror", lambda e: None if "#418" in str(e) else errors.append(f"después de «{list(checks)[-1:]}»: {str(e)[:200]}"))
    pg.goto(BASE + "/"); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(4000)
    call = lambda method, url, body=None: pg.evaluate(API, [method, url, body])
    call("PATCH", "/api/users/me/profile/", {"language": "es"})
    me = call("GET", "/api/users/me/")["data"]["id"]
    pid = call("POST", f"/api/workspaces/{WS}/projects/", {"name": f"Compras y contratos {IDENT}", "identifier": IDENT, "network": 2})["data"]["id"]
    A = f"/api/workspaces/{WS}/projects/{pid}"
    for name in ("In Review", "Approved"):
        assert call("POST", f"{A}/states/", {"name": name, "group": "started", "color": "#8f66dc"})["status"] in (200, 201)
    out = subprocess.run(["docker", "exec", "-i", API_CONTAINER, "python", "manage.py", "shell", "-c", SEED.replace("{ws}", WS).replace("{ident}", IDENT)],
                         capture_output=True, text=True)
    assert "SEED" in out.stdout, out.stderr[-600:]
    made = json.loads(out.stdout.split("SEED", 1)[1])
    made.update({f"m{n}": seq for n, seq in enumerate(made.pop("many"), 1)})
    key = {k: f"{IDENT}-{n}" for k, n in made.items()}
    ids = {k: next(i["id"] for i in call("GET", f"/api/mawesi/workspaces/{WS}/waiting/")["data"]["items"] if i["key"] == v) for k, v in key.items()}
    states = {s["id"]: s["name"] for s in call("GET", f"{A}/states/")["data"]}
    issue = lambda k: call("GET", f"{A}/issues/{ids[k]}/")["data"]
    state = lambda k: states[issue(k)["state_id"]]
    comments = lambda k: [c["comment_html"] for c in call("GET", f"{A}/issues/{ids[k]}/comments/")["data"]]
    counts = lambda: call("GET", f"/api/mawesi/workspaces/{WS}/waiting/?only=counts")["data"]["counts"]

    row = lambda k: pg.locator(f"[data-mawesi=waiting-item][data-key='{key[k]}']")
    pane = pg.locator("[data-mawesi=waiting-pane]")
    press = lambda name: pane.get_by_role("button", name=name, exact=True).click()
    toast = lambda text: pg.get_by_text(text, exact=False).last

    def told(text, timeout=5000):
        """Salió el aviso. Dura 5 s y con el mouse encima espera: así lo que se comprueba antes de deshacer no corre contra el reloj."""
        note = pg.get_by_role("dialog").filter(has_text=text)
        expect(note).to_be_visible(timeout=timeout); note.hover()

    def undo(text):
        """Deshace desde su propio aviso (puede haber varios apilados), que se tiene que cerrar: si no, se podría deshacer dos veces."""
        note = pg.get_by_role("dialog").filter(has_text=text)
        note.get_by_role("button", name="Deshacer").click()
        ok(f"se deshace una sola vez: «{text.replace(IDENT, 'T')}»", lambda: expect(note).to_have_count(0, timeout=3000))

    def attach(k, name, kind, data):
        r = pg.evaluate(UPLOAD, [f"/api/assets/v2/workspaces/{WS}/projects/{pid}/issues/{ids[k]}/attachments/", name, kind, base64.b64encode(data).decode()])
        assert r[0] in (200, 201, 204) and r[1] == 204, (name, r)
    attach("ok", "totales antes y ahora.png", "image/png", png())
    attach("ok", "prueba de carga.pdf", "application/pdf", pdf())
    attach("ok", "registro.txt", "text/plain", b"400 proveedores")
    attach("m1", "solo pdf.pdf", "application/pdf", pdf())
    attach("m2", "danada.png", "image/png", b"esto no es una imagen")

    URL = f"{BASE}/{WS}/mawesi/te-toca/"

    # ---- Con el diseño de siempre: qué aparece y cómo se lee
    pg.goto(URL + "?diseno=anterior", wait_until="networkidle")
    ok("los grupos en orden", lambda: expect(pg.locator(".mw-turn-list h2")).to_have_text([re.compile("Te preguntaron"), re.compile("Para aprobar"), re.compile("Vencidas")]))
    before = counts()
    ok("la pestaña dice lo mismo que el servidor", lambda: expect(pg.locator("[data-mawesi=waiting-tab-mine]")).to_contain_text(str(before["mine"])))
    ok("abre la primera sola", lambda: expect(pane.locator("h2")).to_have_text("Permisos por bodega en la consulta de órdenes"))
    ok("se lee el comentario entero", lambda: expect(pane).to_contain_text("Con eso termino la pantalla hoy."))
    ok("la mención se lee con el nombre", lambda: expect(pane.locator(".ProseMirror")).to_contain_text(re.compile("@\\S")))
    ok("lo viejo, cerrado y con su número", lambda: expect(pg.locator("[data-mawesi=waiting-old] summary")).to_have_text(re.compile("Más de 30 días: \\d+")) or expect(row("old")).to_be_hidden())
    pg.screenshot(path=f"{OUT}/waiting-classic.png")
    row("ok").click()
    ok("las tablas se ven como tablas", lambda: expect(pane.locator(".ProseMirror table td", has_text="400")).to_be_visible())
    ok("un solo editor en la página", lambda: pg.locator(".ProseMirror").count() == 1)
    pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/waiting-review.png")

    # ---- Los archivos de la entrega: abre el más nuevo que se puede ver, y los demás por su nombre
    files = pane.locator("[data-mawesi=waiting-files]")
    names = ["registro.txt", "prueba de carga.pdf", "totales antes y ahora.png"]
    ok("los archivos, lo más nuevo primero", lambda: expect(files.locator("li")).to_have_text(names))
    viewer = pg.evaluate("navigator.pdfViewerEnabled")
    if viewer:
        ok("el PDF se ve en el panel, sin descargarlo", lambda: expect(files.locator("iframe")).to_have_attribute("src", re.compile("^blob:.*#navpanes=0&view=FitH$")))
        pg.wait_for_timeout(1500); files.scroll_into_view_if_needed(); pg.screenshot(path=f"{OUT}/waiting-pdf.png")
    files.get_by_role("button", name=names[2], exact=True).click()
    shot = files.locator(".mw-turn-shot img")
    ok("la imagen se ve", lambda: expect(shot).to_be_visible() or soon(lambda: shot.evaluate("(i) => i.naturalWidth") == 900))
    shot.scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=f"{OUT}/waiting-image.png")
    files.get_by_role("button", name=f"Ver {names[2]} en grande").click()
    big = pg.locator("[data-mawesi=attachment-preview]")
    ok("se abre en grande", lambda: expect(big).to_be_visible())
    pg.keyboard.press("a"); pg.wait_for_timeout(400)
    ok("con la imagen en grande, la A no aprueba", lambda: state("ok") == "In Review")
    pg.keyboard.press("Escape")
    ok("y se cierra con Escape", lambda: expect(big).to_have_count(0))
    files.get_by_role("button", name=names[0], exact=True).click()
    ok("lo que no se puede ver se ofrece para descargar", lambda: expect(files).to_contain_text("Descárgalo para abrirlo.") or expect(files.get_by_role("link", name="Descargar")).to_be_visible())
    row("m2").click()
    ok("una imagen dañada lo dice", lambda: expect(files).to_contain_text("Descárgalo para abrirlo."))
    row("m3").click()
    ok("sin archivos no hay sección", lambda: expect(pane.locator("h2")).to_have_text("Entrega 3 para aprobar junta") or expect(files).to_have_count(0))
    row("due").click()
    ok("una vencida sin comentarios lo dice", lambda: expect(pane).to_contain_text("No tiene comentarios."))

    # ---- Responder
    row("ask").click()
    press("Responder")
    ok("sin texto no responde y dice por qué", lambda: expect(pane.get_by_role("alert")).to_have_text("Escribe una respuesta."))
    pane.get_by_label("Tu respuesta").fill("Solo las suyas.\n<b>Gracias</b>")
    row("back").click(); row("ask").click()
    ok("lo escrito sigue ahí al volver", lambda: expect(pane.get_by_label("Tu respuesta")).to_have_value("Solo las suyas.\n<b>Gracias</b>"))
    press("Responder")
    ok("responder avisa a quién", lambda: told("Respuesta enviada a Ana Rojas"))
    ok("y la quita de la lista", lambda: expect(row("ask")).to_have_count(0))
    ok("queda abierta la siguiente", lambda: expect(pane.locator("h2")).to_have_text("Avisar cuando un contrato vence en 30 días"))
    ok("con el foco en su título", lambda: expect(pane.locator("h2")).to_be_focused())
    ok("el comentario quedó como texto", lambda: any("&lt;b&gt;Gracias" in c for c in comments("ask")))
    undo("Respuesta enviada a Ana Rojas")
    ok("deshacer la devuelve a la lista", lambda: expect(row("ask")).to_have_count(1))
    ok("y borra el comentario", lambda: not any("Gracias" in c for c in comments("ask")))

    # ---- Aprobar
    row("ok").click(); press("Aprobar")
    ok("aprobar dice a qué estado pasó", lambda: told(f"{key['ok']} pasó a «Approved»"))
    ok("aprobada en el servidor", lambda: soon(lambda: state("ok") == "Approved"))
    undo(f"{key['ok']} pasó a «Approved»")
    ok("deshacer la vuelve a revisión", lambda: expect(row("ok")).to_have_count(1) or state("ok") == "In Review")

    # ---- Con el teclado
    row("ok").click()
    expect(pane.locator(".ProseMirror")).to_be_visible(); pg.wait_for_timeout(1100)
    pg.keyboard.press("g"); pg.keyboard.press("a"); pg.wait_for_timeout(600)
    ok("«g» y «a» seguidas son de Plane: no aprueban", lambda: state("ok") == "In Review")
    pg.goto(URL, wait_until="networkidle"); row("ok").click()
    expect(pane.locator(".ProseMirror")).to_be_visible(); pg.wait_for_timeout(1100)
    pg.keyboard.press("d")
    ok("la D abre el motivo, con el cursor y sin escribir la letra", lambda: expect(pane.get_by_role("textbox")).to_be_focused() or expect(pane.get_by_role("textbox")).to_have_value(""))
    pg.keyboard.type("a"); pg.wait_for_timeout(400)
    ok("escribir una a no aprueba", lambda: expect(pane.get_by_role("textbox")).to_have_value("a") or state("ok") == "In Review")
    press("Cancelar"); pg.wait_for_timeout(1100)
    pg.keyboard.press("a"); pg.keyboard.press("a")
    ok("la A aprueba", lambda: told(f"{key['ok']} pasó a «Approved»") or state("ok") == "Approved")
    undo(f"{key['ok']} pasó a «Approved»")
    ok("vuelve a revisión", lambda: expect(row("ok")).to_have_count(1))
    ok("y solo una, aunque se apriete dos veces", lambda: all(state(k) == "In Review" for k in ("back", "m1", "m2", "m3", "m4", "m5")))

    # ---- Varias juntas: solo las que se marcan, y no la que cambió después de marcarla
    bar = pg.locator("[data-mawesi=waiting-marked]")
    box = lambda k: pg.get_by_role("checkbox", name=f"Marcar {key[k]} para aprobar")
    ok("solo se marca lo que se puede aprobar", lambda: pg.get_by_role("checkbox").count() == 7)
    reading = pane.locator("h2").inner_text()
    for k in ("m1", "m2", "m3", "m4", "m5"):
        box(k).check()
    ok("dice cuántas hay marcadas", lambda: expect(bar).to_contain_text("5 marcadas"))
    ok("marcar no cambia lo que se lee", lambda: pane.locator("h2").inner_text() == reading)
    pg.screenshot(path=f"{OUT}/waiting-marked.png")
    bar.get_by_role("button", name="Aprobar las marcadas").click()
    ok("aprueba las cinco", lambda: told("5 tareas aprobadas", 15000) or all(state(f"m{n}") == "Approved" for n in range(1, 6)))
    ok("y no las demás", lambda: state("ok") == "In Review" and state("back") == "In Review")
    ok("no queda nada marcado", lambda: expect(bar).to_have_count(0))
    undo("5 tareas aprobadas")
    ok("se deshacen las cinco", lambda: expect(toast("5 tareas volvieron a como estaban")).to_be_visible(timeout=15000) or all(state(f"m{n}") == "In Review" for n in range(1, 6)))
    for k in ("m1", "m2", "m3"):
        box(k).check()
    call("PATCH", f"{A}/issues/{ids['m2']}/", {"state_id": next(k for k, v in states.items() if v == "Done")})

    def refuse_m3(route):
        if route.request.method == "PATCH":
            route.fulfill(status=409, content_type="application/json", body=json.dumps({"mawesi": "dependency_blocked", "error": "Espera a otra tarea."}))
        else:
            route.continue_()
    pg.route(f"**/issues/{ids['m3']}/", refuse_m3)
    bar.get_by_role("button", name="Aprobar las marcadas").click()
    ok("la que cambió y la frenada no se aprueban, y dice cuáles", lambda: expect(toast("No se aprobaron porque cambiaron o algo las frena")).to_contain_text(re.compile(f"(?=.*{key['m2']}\\b)(?=.*{key['m3']}\\b)"), timeout=15000)
        or [state(k) for k in ("m1", "m2", "m3")] == ["Approved", "Done", "In Review"])
    pg.unroute(f"**/issues/{ids['m3']}/")

    # ---- Devolver
    row("back").click(); press("Devolver")
    ok("el cursor va al campo", lambda: expect(pane.get_by_label("Qué falta (lo lee Lira Documentos)")).to_be_focused())
    press("Devolver")
    ok("sin decir qué falta no devuelve", lambda: expect(pane.get_by_role("alert")).to_contain_text("Escribe qué falta"))
    pane.get_by_role("textbox").fill("El horario es de 8:00 a 17:00.")

    def refuse(route):
        if route.request.method == "PATCH":
            route.fulfill(status=409, content_type="application/json", body=json.dumps({"mawesi": "dependency_blocked", "error": "Espera a otra tarea."}))
        else:
            route.continue_()
    pg.route(f"**/issues/{ids['back']}/", refuse)
    press("Devolver")
    ok("si el servidor la frena, dice el motivo", lambda: expect(toast("Espera a otra tarea.")).to_be_visible())
    ok("una sola vez", lambda: pg.locator("[data-type=error]:visible, [role=alertdialog]:visible, [role=dialog]:visible").filter(has_text="Espera a otra tarea.").count() == 1)
    ok("sigue en la lista, con lo escrito", lambda: expect(row("back")).to_have_count(1) or expect(pane.get_by_role("textbox")).to_have_value("El horario es de 8:00 a 17:00."))
    ok("y no queda un comentario suelto", lambda: soon(lambda: not any("8:00" in c for c in comments("back"))))
    pg.unroute(f"**/issues/{ids['back']}/")
    who = issue("back")["assignee_ids"]
    press("Devolver")
    ok("devolver avisa", lambda: told(f"{key['back']} volvió a «In Progress» con tu comentario"))
    ok("devuelta, con el comentario y los mismos responsables", lambda: state("back") == "In Progress" and any("8:00" in c for c in comments("back")) and issue("back")["assignee_ids"] == who)
    undo(f"{key['back']} volvió a «In Progress»")
    ok("deshacer borra el comentario y vuelve el estado", lambda: expect(row("back")).to_have_count(1) or soon(lambda: state("back") == "In Review" and not any("8:00" in c for c in comments("back"))))

    # ---- La tarea cambió mientras se leía: primero un comentario nuevo del empleado AI, después el estado
    row("ok").click()
    pane.get_by_role("button", name="Aprobar", exact=True).wait_for()
    more = subprocess.run(["docker", "exec", "-i", API_CONTAINER, "python", "manage.py", "shell", "-c", f"""
from plane.db.models import Issue, IssueComment, User
i = Issue.objects.get(pk="{ids['ok']}")
IssueComment.objects.create(issue=i, project_id=i.project_id, workspace_id=i.workspace_id, actor=User.objects.get(email="codigo.ai@mawesi.local"), comment_html="<p>Encontré un error: todavía no la aprueben.</p>")"""], capture_output=True, text=True)
    assert more.returncode == 0, more.stderr[-400:]
    press("Aprobar")
    ok("con un comentario sin leer no aprueba: avisa y lo muestra", lambda: expect(toast(f"{key['ok']} cambió mientras la leías")).to_be_visible() or expect(pane).to_contain_text("todavía no la aprueben") or state("ok") == "In Review")
    pg.wait_for_timeout(500)
    call("PATCH", f"{A}/issues/{ids['ok']}/", {"state_id": next(k for k, v in states.items() if v == "Done")})
    press("Aprobar")
    ok("si cambió mientras tanto, avisa y no la pisa", lambda: expect(toast(f"{key['ok']} cambió mientras la leías")).to_be_visible() or state("ok") == "Done")

    # ---- Vencida
    row("due").click(); press("Cambiar la fecha"); press("Guardar la fecha")
    ok("sin fecha no guarda", lambda: expect(pane.get_by_role("alert")).to_have_text("Elige una fecha de hoy en adelante."))
    pane.get_by_label("Nueva fecha").fill("2035-01-08"); press("Guardar la fecha")
    ok("la fecha nueva la saca de vencidas", lambda: expect(row("due")).to_have_count(0) or issue("due")["target_date"] == "2035-01-08")
    undo(f"{key['due']} vence ahora")
    ok("deshacer vuelve la fecha", lambda: expect(row("due")).to_have_count(1))

    # ---- Sin dueño
    pg.locator("[data-mawesi=waiting-tab-free]").click()
    row("free").click(); press("Tomarla")
    ok("al tomarla pasa a las mías, abierta", lambda: expect(pg.locator("[data-mawesi=waiting-tab-mine]")).to_have_attribute("aria-pressed", "true") or expect(pane.locator("h2")).to_have_text("Mostrar el saldo pendiente por proveedor"))
    ok("y se puede aprobar", lambda: expect(pane.get_by_role("button", name="Aprobar", exact=True)).to_be_visible())
    ok("quedé responsable", lambda: issue("free")["assignee_ids"] == [me])

    # ---- Si la lista no carga
    pg.route("**/waiting/", lambda r: r.abort())
    pg.goto(URL, wait_until="domcontentloaded")
    ok("si no carga, lo dice y deja reintentar", lambda: expect(pg.locator(".mw-turn-empty button")).to_be_visible(timeout=20000))
    pg.unroute("**/waiting/")
    pg.locator(".mw-turn-empty button").click()
    ok("reintentar la trae", lambda: expect(row("ask")).to_be_visible())

    # ---- Diseño nuevo: el contador de la banda
    pg.goto(URL + "?diseno=nuevo", wait_until="networkidle")
    badge = pg.locator(".mw-nav a[aria-current] .mw-count")
    n = counts()["mine"]
    ok("la banda dice cuántas esperan", lambda: expect(badge).to_have_text(str(n)))
    ok("un solo título: sin el encabezado de siempre", lambda: pg.locator("h1").count() == 1)
    pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/waiting-new.png")
    row("ask2").click(); pane.get_by_label("Tu respuesta").fill("A todo el equipo de compras."); press("Responder")
    ok("y baja sin recargar", lambda: expect(badge).to_have_text(str(n - 1)))
    fit = "() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.mw-turn, .mw-turn *')].every((e) => e.closest('.ProseMirror, .sr-only') || e.getBoundingClientRect().right <= innerWidth + 1)"
    for w, h in ((1100, 760), (820, 1000), (390, 844), (360, 740)):
        pg.set_viewport_size({"width": w, "height": h}); pg.wait_for_timeout(500)
        ok(f"nada se sale a {w} px", lambda: pg.evaluate(fit))

    shown = lambda name: pane.get_by_role("button", name=name, exact=True).evaluate("(b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }")
    # ---- El aviso con "Deshacer" no tapa los botones en ninguna pantalla ancha, tampoco con el formulario abierto
    review = next(i for i, name in states.items() if name == "In Review")
    for design, sizes in (("nuevo", ((1440, 900), (1024, 768), (900, 700))), ("anterior", ((1440, 900), (1024, 768)))):
        for w, h in sizes:
            pg.set_viewport_size({"width": w, "height": h})
            pg.goto(f"{URL}?diseno={design}", wait_until="networkidle")
            row("m5").click(); press("Aprobar")
            text = f"{key['m5']} pasó a «Approved»"
            told(text)
            note = pg.get_by_role("dialog").filter(has_text=text)
            row("m4").click()
            ok(f"{design}, {w} px: el aviso no tapa aprobar ni devolver", lambda: soon(lambda: shown("Aprobar") and shown("Devolver"), 3) and note.is_visible() and note.hover() is None)
            press("Devolver")
            ok(f"{design}, {w} px: ni el formulario abierto", lambda: soon(lambda: shown("Devolver") and shown("Cancelar"), 3) and note.is_visible())
            pg.screenshot(path=f"{OUT}/waiting-undo-{design}-{w}.png")
            call("PATCH", f"{A}/issues/{ids['m5']}/", {"state_id": review})
    pg.goto(URL + "?diseno=nuevo", wait_until="networkidle"); pg.set_viewport_size({"width": 360, "height": 740})
    row("back").click()
    ok("en el celular, lo que se lee queda arriba de la lista", lambda: pane.bounding_box()["y"] < row("back").bounding_box()["y"])
    pg.wait_for_timeout(600); pg.screenshot(path=f"{OUT}/waiting-phone.png")
    row("m4").click()
    ok("la entrega es más larga que la pantalla", lambda: soon(lambda: pane.bounding_box()["height"] > 900))
    for name in ("al llegar", "a mitad de la lectura"):
        ok(f"en el celular, aprobar y devolver están a la vista: {name}", lambda: soon(lambda: shown("Aprobar") and shown("Devolver"), 5))
        pg.screenshot(path=f"{OUT}/waiting-phone-long.png")
        pane.locator(".ProseMirror p").nth(14).scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    row("m3").click(); press("Aprobar")
    note = pg.get_by_role("dialog").filter(has_text=f"{key['m3']} pasó a «Approved»")
    expect(note).to_be_visible()
    row("m4").click()
    ok("el aviso para deshacer no tapa los botones", lambda: soon(lambda: shown("Aprobar") and shown("Devolver"), 3) and note.is_visible())
    pg.screenshot(path=f"{OUT}/waiting-phone-undo.png")
    press("Devolver")
    ok("y el formulario no queda tapado", lambda: expect(pane.get_by_role("textbox")).to_be_in_viewport())
    ok("sin errores en la página", lambda: errors == [] or print(errors) or False)
    call("PATCH", "/api/users/me/profile/", {"language": "en"})
    call("DELETE", f"{A}/")
    b.close()

for k, v in checks.items():
    print("OK  " if v else "FALLA", k)
print(f"{sum(checks.values())} de {len(checks)}")
sys.exit(0 if all(checks.values()) else 1)
