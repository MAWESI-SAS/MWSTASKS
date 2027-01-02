"""E2E de "Nada queda en el aire": el "@Nombre" que escribe un empleado AI llega a "Te toca"; la franja de la tarea con sus 4
estados, en la página, en la vista rápida y con los dos diseños; y una tarea con muchos comentarios, que carga cada editor
cuando está cerca de verse.

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/agent.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>) y Docker: las otras personas se cargan en la api.
COMMENTS: cuántos comentarios tiene la tarea larga (60 si falta).
"""
import json, os, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import expect, sync_playwright

BASE, OUT = "http://localhost:8088", sys.argv[1]
WS = f"mawesi-qa-{os.environ['RUN']}"
API_CONTAINER = os.environ.get("API_CONTAINER", "plane-mawesi-full-api-1")
MANY = int(os.environ.get("COMMENTS", 60))
IDENT = "T" + str(int(time.time()))[-5:]
API = """async ([method, url, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1]
    || (await (await fetch('/auth/get-csrf-token/', {credentials: 'include'})).json()).csrf_token;
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
}"""
SEED = """
import json
from plane.db.models import APIToken, Issue, IssueActivity, IssueAssignee, IssueComment, Project, ProjectMember, State, User, Workspace, WorkspaceMember
from plane_mawesi.agents import TOKEN_LABEL
ws = Workspace.objects.get(slug="{ws}"); project = Project.objects.get(workspace=ws, identifier="{ident}")
me = User.objects.get(email="qa@mawesi.local")
def person(email, first, last, ai=False):
    u, _ = User.objects.get_or_create(email=email, defaults=dict(username=email, first_name=first, last_name=last, display_name=email.split("@")[0]))
    WorkspaceMember.objects.get_or_create(workspace=ws, member=u, defaults=dict(role=15))
    ProjectMember.objects.get_or_create(workspace=ws, project=project, member=u, defaults=dict(role=15))
    return u, ai and APIToken.objects.get_or_create(user=u, workspace=ws, label=TOKEN_LABEL)[0].token
bot, token = person("vega.ai@mawesi.local", "Vega", "Código", True)
person("marta.rios@mawesi.local", "Marta", "Ríos"); person("marta.gil@mawesi.local", "Marta", "Gil")
states = {s.name: s for s in State.objects.filter(project=project)}
def task(name, state, assign=False, says=None, mover=None, count=1):
    i = Issue.objects.create(name=name, project=project, workspace=ws, state=states[state], description_html="<p>Lo que se pide en esta tarea.</p>")
    if assign: IssueAssignee.objects.create(issue=i, assignee=bot, project=project, workspace=ws)
    if mover: IssueActivity.objects.create(issue=i, project=project, workspace=ws, actor=mover, verb="updated", field="state", old_value="Todo", new_value=state)
    for n in range(1, count + 1):
        if says: IssueComment.objects.create(issue=i, project=project, workspace=ws, actor=bot, comment_html=says.replace("#", str(n)))
    return [str(i.id), i.sequence_id]
long = "<h3>Avance #</h3><p>Se revisó el <strong>módulo</strong> y quedó <code>listo</code>. Falta el punto # de la lista.</p><ul><li><p>Primero, los datos</p></li><li><p>Después, la pantalla</p></li></ul><pre><code>select # from tareas;</code></pre>"
print("SEED" + json.dumps(dict(token=token, tasks=dict(
    idle=task("Ordenar los permisos", "Todo", True), working=task("Medir la consulta", "In Progress", True, mover=bot),
    review=task("Reporte de pagos", "In Review", says="<p>Listo el reporte.</p>", mover=bot), delivered=task("Guía de ingreso", "Done", says="<p>Lista la guía.</p>"),
    people=task("Una tarea entre personas", "In Progress"), ask=task("Publicar la guía", "In Progress", True, mover=bot),
    vague=task("Elegir el color", "In Progress", True, mover=bot), long=task("Tarea con muchos comentarios", "In Progress", says=long, mover=bot, count={many})))))
"""
# Del clic al siguiente cuadro dibujado, en milisegundos.
CLICK = "(el) => new Promise((done) => { const t = performance.now(); el.click(); requestAnimationFrame(() => setTimeout(() => done(Math.round(performance.now() - t)))); })"
checks = {}


def ok(name, check):
    """Corre `check` (expect de Playwright, o algo que devuelve verdadero o falso) y lo anota sin cortar la prueba."""
    try:
        checks[name] = check() is not False
    except Exception as e:
        checks[name] = False
        print(name, str(e)[:400])
    print("OK  " if checks[name] else "FALLA", name, flush=True)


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
    me = call("GET", "/api/users/me/")["data"]
    my_name = f"{me['first_name']} {me['last_name']}".strip()
    pid = call("POST", f"/api/workspaces/{WS}/projects/", {"name": f"Entregas {IDENT}", "identifier": IDENT, "network": 2})["data"]["id"]
    A = f"/api/workspaces/{WS}/projects/{pid}"
    for name in ("In Review", "Approved"):
        assert call("POST", f"{A}/states/", {"name": name, "group": "started", "color": "#8f66dc"})["status"] in (200, 201)
    out = subprocess.run(["docker", "exec", "-i", API_CONTAINER, "python", "manage.py", "shell", "-c",
                          SEED.replace("{ws}", WS).replace("{ident}", IDENT).replace("{many}", str(MANY))], capture_output=True, text=True)
    assert "SEED" in out.stdout, out.stderr[-600:]
    made = json.loads(out.stdout.split("SEED", 1)[1])
    ids = {k: v[0] for k, v in made["tasks"].items()}; key = {k: f"{IDENT}-{v[1]}" for k, v in made["tasks"].items()}

    def bot_says(k, html):
        """Como lo manda el empleado AI: por la ruta de la web, con su token."""
        r = urllib.request.Request(f"{BASE}{A}/issues/{ids[k]}/comments/", json.dumps({"comment_html": html}).encode(), {"X-Api-Key": made["token"], "Content-Type": "application/json"})
        return json.loads(urllib.request.urlopen(r).read())["comment_html"]

    said = bot_says("ask", f"<p>@{my_name}, ¿publico la guía hoy?</p>")
    ok("el @Nombre de un empleado AI queda como mención", lambda: f'entity_identifier="{me["id"]}"' in said and f"@{my_name}" not in said)
    vague = bot_says("vague", "<p>@Marta, ¿azul o verde?</p>")
    ok("si puede ser más de una persona, el texto queda igual", lambda: "@Marta, ¿azul o verde?" in vague and "mention-component" not in vague)
    mine = lambda: {i["key"]: i["group"] for i in call("GET", f"/api/mawesi/workspaces/{WS}/waiting/")["data"]["items"]}
    ok("y solo la primera llega a Te toca", lambda: [mine().get(key[k]) for k in ("ask", "vague")] == ["ask", None])

    strip = pg.locator("[data-mawesi=agent-strip]")
    browse = lambda k: pg.goto(f"{BASE}/{WS}/browse/{key[k]}/", wait_until="domcontentloaded")
    shows = lambda state, label, text: (expect(strip).to_have_attribute("data-state", state, timeout=30000), expect(strip).to_contain_text(label), expect(strip).to_contain_text(text))
    for k, state, label, text in (
        ("idle", "idle", "Sin empezar", "Le toca a Vega Código. Todavía no empezó."),
        ("working", "working", "Trabajando", "Vega Código está en esta tarea."),
        ("ask", "waiting", "Te espera", "Vega Código te mencionó y espera tu respuesta."),
        ("review", "waiting", "Espera a una persona", "Falta que alguien del proyecto la apruebe o la devuelva."),
        ("delivered", "delivered", "Entregada", "La entregó Vega Código."),
    ):
        browse(k)
        ok(f"franja: {label.lower()}", lambda: shows(state, label, text))
        pg.screenshot(path=f"{OUT}/agent-{k}.png")
    browse("people")
    expect(pg.locator("[data-mawesi=to-comments]")).to_be_visible(timeout=30000); pg.wait_for_timeout(1000)
    ok("entre personas no hay franja", lambda: expect(strip).to_have_count(0))

    browse("ask"); expect(strip).to_have_attribute("data-state", "waiting", timeout=30000)
    call("POST", f"{A}/issues/{ids['ask']}/comments/", {"comment_html": "<p>Sí, hoy.</p>"})
    pg.reload(); ok("al contestar deja de esperar", lambda: shows("working", "Trabajando", "Vega Código"))
    states = {s["name"]: s["id"] for s in call("GET", f"{A}/states/")["data"]}
    call("PATCH", f"{A}/issues/{ids['review']}/", {"state_id": states["In Progress"]})
    soon(lambda: call("GET", f"/api/mawesi/workspaces/{WS}/projects/{pid}/issues/{ids['review']}/agent/")["data"]["status"]["returned"], 30)  # el historial lo escribe el worker
    browse("review"); ok("devuelta: dice que no la retomó", lambda: shows("idle", "Sin empezar", "Todavía no la retomó."))

    pg.goto(f"{BASE}/{WS}/projects/{pid}/issues/?peekProject={pid}&peekIssue={ids['working']}&peekId={ids['working']}", wait_until="domcontentloaded")
    pg.get_by_text("Medir la consulta").first.wait_for(timeout=30000)
    if not soon(lambda: strip.count() > 0, 6):
        pg.get_by_text("Medir la consulta").first.click()
    ok("franja en la vista rápida", lambda: shows("working", "Trabajando", "Vega Código está en esta tarea."))
    pg.screenshot(path=f"{OUT}/agent-peek.png")

    # Muchos comentarios
    block = pg.locator("[id^=comment-]")
    editors = pg.locator("[id^=comment-] .ProseMirror")
    browse("long"); expect(block).to_have_count(MANY, timeout=60000); pg.wait_for_timeout(1500)
    print("editores cargados al abrir:", editors.count(), "de", MANY)
    ok("al abrir solo carga los editores que están cerca", lambda: editors.count() < 25)
    ok("el texto de todos está en la página", lambda: pg.evaluate("(n) => [...document.querySelectorAll('[id^=comment-]')].filter((c) => /Avance \\d+/.test(c.textContent)).length === n", MANY))
    times = [pg.locator("[data-mawesi=detail-menu]").first.evaluate(CLICK)] if pg.locator("[data-mawesi=detail-menu]").count() else []
    pg.keyboard.press("Escape")
    tab = lambda name: pg.get_by_role("tab", name=re.compile(name)).or_(pg.get_by_role("button", name=re.compile(f"^{name}"))).first
    for name in ("Historial", "Comentarios"):
        times.append(tab(name).evaluate(CLICK)); pg.wait_for_timeout(800)
    print("del clic al siguiente cuadro, en ms:", times)
    ok("responde a un clic en menos de 1 s", lambda: max(times) < 1000)
    last = block.last
    last.scroll_into_view_if_needed()
    ok("al llegar al último, carga su editor", lambda: expect(last.locator(".ProseMirror")).to_be_visible(timeout=10000))
    ok("con su formato", lambda: expect(last.locator(".ProseMirror h3")).to_contain_text("Avance"))
    pg.screenshot(path=f"{OUT}/agent-comments.png")
    # Quien los leyó todos no puede quedar con un editor abierto por comentario: el siguiente clic tarda segundos.
    for i in range(MANY - 1, -1, -2):
        block.nth(i).evaluate("(el) => el.scrollIntoView({ block: 'start' })"); pg.wait_for_timeout(80)
    ok("al recorrerlos todos, los que quedan lejos cierran su editor", lambda: soon(lambda: 0 < editors.count() < 30))
    after = tab("Historial").evaluate(CLICK); tab("Comentarios").evaluate(CLICK)
    print("del clic al siguiente cuadro después de recorrerlos, en ms:", after)
    ok("y el clic sigue respondiendo en menos de 1 s", lambda: after < 1000)
    middle = block.nth(MANY // 2).get_attribute("id")
    pg.goto("about:blank"); pg.goto(f"{BASE}/{WS}/browse/{key['long']}/#{middle}", wait_until="domcontentloaded")
    inside = lambda: pg.evaluate("(id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return !!r && r.top > 0 && r.top < innerHeight }", middle)
    ok("el enlace a un comentario lleva hasta él", lambda: soon(inside, 30) and (pg.wait_for_timeout(2500) or inside()))
    ok("y se lee con su formato", lambda: expect(pg.locator(f"[id='{middle}'] .ProseMirror")).to_be_visible(timeout=10000))

    # Editar un comentario propio: el formulario de Plane usa el lector que ahora se carga después.
    mine_id = call("POST", f"{A}/issues/{ids['long']}/comments/", {"comment_html": "<p>Mi comentario</p>"})["data"]["id"]
    pg.goto("about:blank"); pg.goto(f"{BASE}/{WS}/browse/{key['long']}/#comment-{mine_id}", wait_until="domcontentloaded")
    own = pg.locator(f"[id='comment-{mine_id}']"); expect(own.locator(".ProseMirror")).to_be_visible(timeout=40000)
    card = pg.locator(f"[id='{mine_id}']").first; card.hover()
    card.get_by_role("button").last.click(); pg.get_by_role("menuitem", name=re.compile("Editar|Edit")).click()
    field = own.locator(".ProseMirror[contenteditable=true]"); field.click(); pg.keyboard.press("End"); pg.keyboard.type(" corregido"); pg.keyboard.press("Enter")
    ok("editar un comentario sigue igual", lambda: expect(own.locator(".ProseMirror[contenteditable=false]")).to_have_text("Mi comentario corregido", timeout=15000))

    # Diseño nuevo y celular
    pg.goto(f"{BASE}/{WS}/browse/{key['working']}/?diseno=nuevo", wait_until="domcontentloaded")
    ok("franja con el diseño nuevo", lambda: (expect(pg.locator("[data-mawesi=design-task]")).to_be_visible(timeout=30000), shows("working", "Trabajando", "Vega Código")))
    pg.screenshot(path=f"{OUT}/agent-new.png")
    pg.goto(f"{BASE}/{WS}/browse/{key['working']}/?diseno=anterior", wait_until="domcontentloaded"); expect(strip).to_be_visible(timeout=30000)
    pg.set_viewport_size({"width": 390, "height": 800}); pg.wait_for_timeout(600)
    ok("en el celular entra a lo ancho", lambda: strip.evaluate("(el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth }"))
    pg.screenshot(path=f"{OUT}/agent-phone.png")
    ok("sin errores en la página", lambda: not errors or print(errors) or False)
    call("PATCH", "/api/users/me/profile/", {"language": "en"})
    call("DELETE", f"{A}/")
    b.close()

print(f"{sum(checks.values())} de {len(checks)}")
sys.exit(0 if all(checks.values()) else 1)
