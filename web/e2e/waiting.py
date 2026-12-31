"""E2E de "Te toca": la lista por grupos, leer el comentario entero, responder, aprobar, devolver, cambiar la fecha y tomar
una sin dueño, con su "Deshacer"; qué pasa si la tarea cambió o el servidor la frena; lo viejo aparte; el contador de la
banda del diseño nuevo; y el celular.

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/waiting.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>) y Docker: las otras personas se cargan en la api.
"""
import json, os, re, subprocess, sys, time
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
    free=task("Mostrar el saldo pendiente por proveedor", "In Review", code, "<p>El saldo aparece en la ficha y en la lista. Se actualiza al registrar un pago.</p>", 4, mine=False),
    free2=task("Exportar las horas del mes a Excel", "In Review", docs, "<p>Comparé la exportación con el reporte en pantalla: 212 filas y el mismo total de horas.</p>", 6, mine=False))))
"""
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
    key = {k: f"{IDENT}-{n}" for k, n in json.loads(out.stdout.split("SEED", 1)[1]).items()}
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

    def undo(text):
        """Deshace desde su propio aviso (puede haber varios apilados), que se tiene que cerrar: si no, se podría deshacer dos veces."""
        note = pg.get_by_role("dialog").filter(has_text=text)
        note.get_by_role("button", name="Deshacer").click()
        ok(f"se deshace una sola vez: «{text.replace(IDENT, 'T')}»", lambda: expect(note).to_have_count(0, timeout=3000))

    URL = f"{BASE}/{WS}/mawesi/te-toca/"

    # ---- Con el diseño de siempre: qué aparece y cómo se lee
    pg.goto(URL, wait_until="networkidle")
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
    ok("responder avisa a quién", lambda: expect(toast("Respuesta enviada a Ana Rojas")).to_be_visible())
    ok("y la quita de la lista", lambda: expect(row("ask")).to_have_count(0))
    ok("queda abierta la siguiente", lambda: expect(pane.locator("h2")).to_have_text("Avisar cuando un contrato vence en 30 días"))
    ok("con el foco en su título", lambda: expect(pane.locator("h2")).to_be_focused())
    ok("el comentario quedó como texto", lambda: any("&lt;b&gt;Gracias" in c for c in comments("ask")))
    undo("Respuesta enviada a Ana Rojas")
    ok("deshacer la devuelve a la lista", lambda: expect(row("ask")).to_have_count(1))
    ok("y borra el comentario", lambda: not any("Gracias" in c for c in comments("ask")))

    # ---- Aprobar
    row("ok").click(); press("Aprobar")
    ok("aprobar dice a qué estado pasó", lambda: expect(toast(f"{key['ok']} pasó a «Approved»")).to_be_visible())
    ok("aprobada en el servidor", lambda: soon(lambda: state("ok") == "Approved"))
    undo(f"{key['ok']} pasó a «Approved»")
    ok("deshacer la vuelve a revisión", lambda: expect(row("ok")).to_have_count(1) or state("ok") == "In Review")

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
    ok("devolver avisa", lambda: expect(toast(f"{key['back']} volvió a «In Progress» con tu comentario")).to_be_visible())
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
    row("back").click()
    ok("en el celular, lo que se lee queda arriba de la lista", lambda: pane.bounding_box()["y"] < row("back").bounding_box()["y"])
    pg.wait_for_timeout(600); pg.screenshot(path=f"{OUT}/waiting-phone.png")
    ok("sin errores en la página", lambda: errors == [] or print(errors) or False)
    call("PATCH", "/api/users/me/profile/", {"language": "en"})
    call("DELETE", f"{A}/")
    b.close()

for k, v in checks.items():
    print("OK  " if v else "FALLA", k)
print(f"{sum(checks.values())} de {len(checks)}")
sys.exit(0 if all(checks.values()) else 1)
