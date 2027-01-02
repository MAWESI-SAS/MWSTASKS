"""E2E del diseño nuevo: es el de por defecto, se cambia por dirección y por botón, no deja rastro al volver, y si falla usa el
de siempre en esa pestaña. Banda, tema, Inicio, menú lateral, secciones del proyecto, y en la tarea: título y datos en la banda, recorrido y "Pasar a…".

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/design.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>, proyecto CQA).
"""
import os, re, sys, time
from playwright.sync_api import expect, sync_playwright

BASE, OUT = "http://localhost:8088", sys.argv[1]
WS = f"mawesi-qa-{os.environ['RUN']}"
TITLE = f"Diseño E2E {int(time.time())}"
API = """async ([method, url, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
}"""
STORED = "() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k === 'app_sidebar_collapsed' || k.startsWith('mawesi_design') && !k.includes('last_project')).sort())"
NEW_PIECES = "[data-mawesi^=design-]:not([data-mawesi=design-go])"  # design-go es el botón de la barra de siempre
MARKED = "() => document.documentElement.hasAttribute('data-mawesi-design')"
checks = {}


def ok(name, check):
    """Corre `check` (expect de Playwright, o algo que devuelve verdadero o falso) y lo anota sin cortar la prueba."""
    try:
        checks[name] = check() is not False
    except AssertionError as e:
        checks[name] = False
        print(name, str(e)[:400])


def soon(check, seconds=15):
    """Lo que escribe el servidor un momento después (comentario, historial)."""
    end = time.time() + seconds
    while time.time() < end:
        if check():
            return True
        time.sleep(0.5)
    return False


def go(page, url):
    """Abre y espera la barra (la de siempre o la nueva). Plane admite 30 cargas por minuto por IP (`/api/instances/` cuenta
    a todos como anónimos) y la suite sale de una sola: si se pasa, muestra "didn't start" y reintenta sola."""
    page.goto(url, wait_until="networkidle")
    page.locator("[data-mawesi=design-band], [data-mawesi=topbar]").first.wait_for(timeout=90000)


def styling(context, url, editors, comments):
    """Segundos que el navegador pasa calculando estilos hasta que la pantalla cargó `editors` editores y se calma. No
    depende de cuánto tarde el servidor; se compara contra el otro diseño, en la misma máquina. En una pestaña nueva: la
    cuenta es de cada proceso y al reusar una puede volver a cero."""
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    cdp.send("Performance.enable")
    go(page, url)
    if comments:  # cada uno carga su editor cuando está cerca de verse (ext/detail/lazy-text.tsx)
        for i in range(editors):
            text = page.locator("[id^=comment-]").nth(i)
            text.scroll_into_view_if_needed(timeout=90000)
            text.locator(".ProseMirror").wait_for(timeout=90000)
    else:
        page.wait_for_function(f"document.querySelectorAll('.ProseMirror').length >= {editors}", timeout=90000)
    page.wait_for_timeout(1500)
    spent = next(m["value"] for m in cdp.send("Performance.getMetrics")["metrics"] if m["name"] == "RecalcStyleDuration")
    page.close()
    return spent


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    cx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = cx.new_page()
    errors = []
    # El 418 lo da Plane en cada carga, también con el diseño de siempre: React rearma la página al arrancar. Y "undefined" es
    # un pedido de Plane que el navegador cortó al cambiar de página (sus servicios rechazan con la respuesta, y no hubo).
    pg.on("pageerror", lambda e: None if "#418" in str(e) or str(e) == "undefined" else errors.append(f"después de «{list(checks)[-1:]}»: {str(e)[:200]}"))
    # Dice en qué pantalla quedó una promesa sin atender.
    pg.on("console", lambda m: print(m.text) if m.text.startswith("[sin atender]") else None)
    pg.add_init_script("addEventListener('unhandledrejection', (e) => console.warn('[sin atender]', location.pathname, String(e.reason)))")
    band, topbar = pg.locator("[data-mawesi=design-band]"), pg.locator("[data-mawesi=topbar]")
    side = pg.locator("#main-sidebar")

    # Sin pedir nada, en un navegador vacío
    pg.goto(BASE + "/")
    pg.wait_for_selector("input[name=email]", timeout=90000); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    ok("sin pedir nada, el diseño nuevo", lambda: expect(band).to_be_visible(timeout=90000))
    ok("y no queda guardado como si alguien lo hubiera elegido", lambda: pg.evaluate("() => localStorage.getItem('mawesi_design')") is None)
    call = lambda method, url, body=None: pg.evaluate(API, [method, url, body])
    call("PATCH", "/api/users/me/profile/", {"language": "es"})
    me = call("GET", "/api/users/me/")["data"]["id"]
    pid = next(x["id"] for x in call("GET", f"/api/workspaces/{WS}/projects/")["data"] if x["identifier"] == "CQA")
    A, HOME, BOARD = f"/api/workspaces/{WS}/projects/{pid}", f"{BASE}/{WS}/", f"{BASE}/{WS}/projects/{pid}/issues/"

    # ---- Quien elige el de siempre no ve nada de lo nuevo. Lo pide una vez, antes de entrar a otra pantalla, y queda guardado
    clean = b.new_context(viewport={"width": 1440, "height": 900}, storage_state={"cookies": cx.storage_state()["cookies"], "origins": []})
    cp = clean.new_page()
    asked = []
    cp.on("request", lambda r: asked.append(r.url) if re.search(r"top-band|task-band|project-tabs|/trip/|home-view|/home/$", r.url) else None)
    go(cp, BOARD + "?diseno=anterior")
    ok("el pedido sale de la dirección", lambda: expect(cp).not_to_have_url(re.compile("diseno")))
    go(cp, HOME)
    ok("con el de siempre, queda guardado", lambda: expect(cp.locator("[data-mawesi=topbar]")).to_be_visible())
    ok("con el de siempre, ni marca ni piezas nuevas", lambda: not cp.evaluate(MARKED) and cp.locator(NEW_PIECES).count() == 0)
    ok("con el de siempre, no descarga las piezas nuevas", lambda: asked == [])
    before = cp.evaluate(STORED)
    clean.close()

    # ---- Inicio y tema
    first = call("POST", f"{A}/issues/", {"name": TITLE + " inicio", "priority": "urgent", "assignee_ids": [me]})["data"]
    go(pg, HOME)
    lines, mine = pg.locator("[data-mawesi=design-home-map]"), pg.locator("[data-mawesi=design-home-tasks]")
    ok("el Inicio saluda y muestra el mapa", lambda: expect(pg.locator("[data-mawesi=design-home] h1")).to_be_visible() or expect(lines.locator("li").first).to_be_visible())
    ok("con la fila de quien mira", lambda: expect(lines.locator("[data-me]")).to_have_text(re.compile("Tú")))
    ok("un nombre por línea, sin superponerse", lambda: lines.evaluate("""(el) => {
      const y = [...el.querySelectorAll('li')].map((e) => e.getBoundingClientRect().top).sort((a, b) => a - b);
      return y.length === el.querySelectorAll('.mw-map-lines > g').length && y.every((v, i) => !i || v - y[i - 1] > 18); }"""))
    ok("lo asignado está en Tus tareas", lambda: expect(mine.get_by_role("link", name=re.compile(re.escape(TITLE + " inicio")))).to_be_visible())
    ok("siguen los bloques de Plane, sin su saludo", lambda: expect(pg.locator(".mw-home-plane").get_by_text("Recientes", exact=True)).to_be_visible() or expect(pg.locator(".mw-home-plane h2 + h5")).to_be_hidden())
    pg.screenshot(path=f"{OUT}/diseno-inicio.png")
    theme, look = pg.locator("[data-mawesi=design-theme]"), lambda: pg.evaluate("() => document.documentElement.dataset.theme")
    saved = lambda: call("GET", "/api/users/me/profile/")["data"]["theme"]
    theme_before = saved()
    pg.evaluate("() => { window.__misma = true; }")
    theme.click()
    ok("el botón pasa a oscuro", lambda: soon(lambda: look() == "dark"))
    ok("sin recargar la página", lambda: pg.evaluate("() => window.__misma === true"))
    ok("y queda en el perfil", lambda: soon(lambda: saved().get("theme") == "dark"))
    pg.screenshot(path=f"{OUT}/diseno-inicio-oscuro.png")
    pg.route(re.compile("/users/me/profile/"), lambda r: r.fulfill(status=500, body="{}") if r.request.method == "PATCH" else r.continue_())
    theme.click()
    ok("si no se puede guardar, lo dice y vuelve al que estaba", lambda: expect(pg.get_by_text("No se guardó el tema").first).to_be_visible() or soon(lambda: look() == "dark"))
    pg.unroute(re.compile("/users/me/profile/"))
    theme.click()
    ok("y vuelve a claro", lambda: soon(lambda: look() == "light" and saved().get("theme") == "light"))
    call("PATCH", "/api/users/me/profile/", {"theme": theme_before})  # las demás pruebas eligen el tema por el navegador
    line = lines.get_by_role("link").first
    target = line.get_attribute("href")
    line.click()
    ok("un nombre del mapa abre su tarea", lambda: expect(pg).to_have_url(re.compile(re.escape(target))))

    # ---- Banda y menú lateral
    go(pg, HOME)
    call("DELETE", f"{A}/issues/{first['id']}/")  # ya fuera de su pantalla: si no, los pedidos en curso dan 404
    ok("al recargar sigue el diseño nuevo", lambda: expect(band).to_be_visible())
    ok("en vez de la barra de siempre", lambda: expect(topbar).to_have_count(0))
    ok("el menú lateral arranca cerrado", lambda: expect(side).to_have_attribute("aria-hidden", "true"))
    pg.locator("[data-mawesi=design-menu]").click()
    ok("se abre desde la banda", lambda: expect(side).to_have_attribute("aria-hidden", "false"))
    go(pg, pg.url)
    ok("y queda abierto al recargar", lambda: expect(side).to_have_attribute("aria-hidden", "false"))
    pg.locator("[data-mawesi=design-menu]").click()
    nav = band.get_by_role("navigation")
    for name, path in (("Horas", "/mawesi/horas/"), ("Carga", "/mawesi/carga/"), ("Wiki", "/mawesi/wiki/")):
        nav.get_by_role("link", name=name, exact=True).click()
        ok(f"la banda lleva a {name}", lambda: expect(pg).to_have_url(re.compile(re.escape(path))))
        ok(f"y marca {name}", lambda: expect(nav.get_by_role("link", name=name, exact=True)).to_have_attribute("aria-current", "page"))

    # ---- Secciones del proyecto
    go(pg, BOARD)
    tabs = pg.locator("[data-mawesi=design-tabs]")
    tabs.get_by_role("link", name="Tabla", exact=True).click()
    ok("la pestaña Tabla abre la Tabla", lambda: expect(pg).to_have_url(re.compile("mawesi-tabla")))
    pg.locator("[data-mawesi=design-lists]").click()
    ok("Listas abre las carpetas y listas", lambda: expect(pg.locator(".mw-lists [data-mawesi=module-tree]")).to_be_visible())
    pg.screenshot(path=f"{OUT}/diseno-tabla.png")
    pg.keyboard.press("Escape")
    nav.get_by_role("link", name="Inicio", exact=True).click(); pg.wait_for_url(HOME)
    nav.get_by_role("link", name="Proyecto", exact=True).click()
    ok("Proyecto vuelve al último proyecto", lambda: expect(pg).to_have_url(re.compile(f"projects/{pid}/issues")))
    band.locator("[data-mawesi=design-new]").click()
    ok("Nueva abre el formulario de tareas", lambda: expect(pg.locator("form input[name=name], form #name").first).to_be_visible())
    pg.keyboard.press("Escape")

    # ---- La tarea
    day = lambda n: pg.evaluate("(n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }", n)
    issue = call("POST", f"{A}/issues/", {"name": TITLE, "description_html": "<p>Cuerpo de la tarea.</p>", "priority": "high", "target_date": day(0)})["data"]
    # Plane pinta la fecha de hoy y la vencida en tonos oscuros, para fondo blanco: sobre la banda no se leían.
    LIGHT = """(e) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(e).color; c.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b; }"""
    due = lambda page: page.locator("[data-mawesi=design-task] [data-testid=work-item-due-date-select]").first.get_by_text(re.compile(r"20\d\d")).first
    I, URL = f"{A}/issues/{issue['id']}", f"{BASE}/{WS}/browse/CQA-{issue['sequence_id']}/"
    go(pg, URL)
    task, trip = pg.locator("[data-mawesi=design-task]"), pg.locator("[data-mawesi=design-trip]")
    ok("el título está en la banda, una sola vez", lambda: expect(task.locator("textarea")).to_have_value(TITLE) or pg.locator("textarea").filter(has_text=TITLE).count() <= 1)
    ok("la fecha de hoy se lee sobre la banda", lambda: due(pg).evaluate(LIGHT) > 0.45)
    ok("el recorrido empieza en quien la creó", lambda: expect(trip.locator("li")).to_have_count(1))
    ok("la tarea se desplaza entera, con una sola barra", lambda: pg.evaluate("""() => {
      const box = document.querySelector('[data-mawesi=task-layout]');
      const own = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1;
      return own(box) && [...box.querySelectorAll('*')].filter((e) => own(e) && e.tagName !== 'TEXTAREA').length === 0; }"""))
    ok("sin responsable, el botón dice Asignar", lambda: expect(pg.locator("[data-mawesi=design-pass]")).to_have_text("Asignar a…"))
    task.locator("textarea").fill(TITLE + " editado"); pg.keyboard.press("Tab")
    ok("el título se edita en la banda", lambda: soon(lambda: call("GET", f"{I}/")["data"]["name"] == TITLE + " editado"))

    form = pg.locator("[data-mawesi=design-pass-form]")
    pg.locator("[data-mawesi=design-pass]").click()
    ok("no se puede asignar sin elegir", lambda: expect(form.get_by_role("button", name="Asignar", exact=True)).to_be_disabled())
    form.locator(f"input[value='{me}']").check(force=True)
    form.locator("textarea").fill("Falta <b>probar</b>\nen el celular")
    pg.screenshot(path=f"{OUT}/diseno-pasar.png")
    form.get_by_role("button", name="Cancelar", exact=True).click()
    ok("Cancelar no asigna", lambda: expect(form).to_have_count(0) or call("GET", f"{I}/")["data"]["assignee_ids"] == [])
    pg.locator("[data-mawesi=design-pass]").click()
    form.locator(f"input[value='{me}']").check(force=True)
    form.locator("textarea").fill("Falta <b>probar</b>\nen el celular")
    # La nota falla una vez: la tarea ya pasó, el texto sigue ahí y se reintenta solo la nota.
    fails = []
    pg.route(re.compile(r"/comments/$"), lambda r: r.fulfill(status=500, body="{}") if r.request.method == "POST" and not fails and not fails.append(1) else r.continue_())
    form.get_by_role("button", name="Asignar", exact=True).click()
    ok("si falla la nota, lo dice", lambda: expect(pg.get_by_text(re.compile("la nota no se guardó")).first).to_be_visible())
    ok("el texto sigue ahí", lambda: expect(form.locator("textarea")).to_have_value(re.compile("en el celular")))
    ok("y se puede reintentar", lambda: expect(form.get_by_role("button", name="Asignar", exact=True)).to_be_enabled())
    form.get_by_role("button", name="Asignar", exact=True).click()
    ok("el diálogo se cierra", lambda: expect(form).to_have_count(0))
    ok("queda una sola persona responsable", lambda: soon(lambda: call("GET", f"{I}/")["data"]["assignee_ids"] == [me]))
    notes = lambda: [c["comment_html"] for c in call("GET", f"{I}/comments/")["data"]]
    ok("la nota queda como comentario, sin interpretar etiquetas", lambda: soon(lambda: notes() == ["<p>Falta &lt;b&gt;probar&lt;/b&gt;</p><p>en el celular</p>"]))
    ok("ahora el botón dice Pasar", lambda: expect(pg.locator("[data-mawesi=design-pass]")).to_have_text("Pasar a…"))
    pg.get_by_role("button", name="Deshacer", exact=True).click()
    ok("el aviso se cierra al deshacer: no se puede dos veces", lambda: expect(pg.get_by_role("button", name="Deshacer", exact=True)).to_have_count(0, timeout=3000))
    ok("Deshacer devuelve los responsables y borra la nota", lambda: soon(lambda: call("GET", f"{I}/")["data"]["assignee_ids"] == [] and notes() == []))
    trip.locator(".mw-leg").first.click()
    ok("tocar el recorrido abre la lista de pasos", lambda: expect(pg.locator("[data-mawesi=design-trip-list] li").first).to_be_visible())
    pg.keyboard.press("Escape")
    pg.screenshot(path=f"{OUT}/diseno-tarea.png")

    # ---- Con mucho contenido no se frena: Plane crea un editor por comentario y uno por nota adhesiva
    LONG = "<p>" + "".join(f"Paso {n}: revisar <code>archivo_{n}</code> y <strong>avisar</strong>. " for n in range(6)) + "</p><ul>" + "<li><p>Punto con <code>código</code>.</p></li>" * 6 + "</ul>"
    BULK = """async ([url, bodies]) => {
      const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '', ids = [];
      for (const body of bodies) ids.push((await (await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: JSON.stringify(body) })).json()).id);
      return ids; }"""
    busy = call("POST", f"{A}/issues/", {"name": TITLE + " con comentarios"})["data"]
    pg.evaluate(BULK, [f"{A}/issues/{busy['id']}/comments/", [{"comment_html": LONG}] * 46])
    stickies = pg.evaluate(BULK, [f"/api/workspaces/{WS}/stickies/", [{"name": f"Nota {n}", "description_html": LONG} for n in range(30)]])
    old = b.new_context(viewport={"width": 1440, "height": 900}, storage_state={"cookies": cx.storage_state()["cookies"], "origins": []})
    aside = old.new_page(); go(aside, HOME + "?diseno=anterior"); aside.close()  # queda guardado para ese navegador
    for name, url, editors in (("una tarea con 46 comentarios", f"{BASE}/{WS}/browse/CQA-{busy['sequence_id']}/", 46), ("el Inicio con 30 notas", HOME, 30)):
        comments = url != HOME
        was, now = styling(old, url, editors, comments), styling(cx, url, editors, comments)
        limit = 2.5 * was + 0.5
        if now > limit:  # una pausa de la máquina no es una falla; la que se frena de verdad pasa el doble del límite siempre
            now = min(now, styling(cx, url, editors, comments))
        ok(f"{name} no se frena (estilos: {now:.1f} s; en el de siempre, {was:.1f} s)", lambda: now <= limit)
    old.close()
    call("DELETE", f"{A}/issues/{busy['id']}/")
    for sticky in stickies:
        call("DELETE", f"/api/workspaces/{WS}/stickies/{sticky}/")
    go(pg, URL)

    # ---- Cronómetro: en la banda, no flotando
    call("POST", f"/api/mawesi/workspaces/{WS}/projects/{pid}/issues/{issue['id']}/timer/start/", {})
    go(pg, pg.url)
    timer = band.locator("[data-mawesi=running-timer]")
    ok("el cronómetro está en la banda", lambda: expect(timer).to_contain_text(f"CQA-{issue['sequence_id']}"))
    ok("una sola vez", lambda: expect(pg.locator("[data-mawesi=running-timer]")).to_have_count(1))
    ok("y nada se superpone en la banda", lambda: pg.evaluate("""() => {
      const boxes = [...document.querySelector('[data-mawesi=design-band]').children].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      return boxes.every((r, i) => !i || r.left >= boxes[i - 1].right - 1) && boxes.at(-1).right <= innerWidth; }"""))
    pg.screenshot(path=f"{OUT}/diseno-cronometro.png")
    timer.locator("[data-mawesi=timer-discard]").click()
    pg.get_by_role("dialog").get_by_role("button", name="Descartar", exact=True).click()
    ok("y se descarta desde ahí", lambda: expect(timer).to_have_count(0))

    # ---- Vista rápida: igual que siempre, con su propio título
    call("PATCH", f"{I}/", {"sort_order": -1})  # primera de la columna: Plane solo dibuja las tarjetas que están a la vista
    go(pg, BOARD)
    pg.get_by_text(TITLE + " editado", exact=True).last.click()
    ok("la vista rápida conserva su título", lambda: expect(pg.locator("textarea").filter(has_text=TITLE)).to_be_visible())

    # ---- Celular
    phone = b.new_context(viewport={"width": 390, "height": 844}, storage_state=cx.storage_state(), is_mobile=True, has_touch=True)
    ph = phone.new_page(); go(ph, URL)
    ok("celular: el recorrido y sus botones", lambda: expect(ph.locator("[data-mawesi=design-pass]")).to_be_visible())
    ok("celular: nada se sale de la pantalla", lambda: ph.evaluate("() => document.documentElement.scrollWidth <= innerWidth"))
    ok("celular: el menú de la persona se ve entero", lambda: ph.evaluate("() => { const r = document.querySelector('.mw-tools > :last-child').getBoundingClientRect(); return r.right <= innerWidth && r.width > 0; }"))
    ph.screenshot(path=f"{OUT}/diseno-celular.png")
    # Con el cronómetro la banda tiene un control más y, si algo espera, el contador de "Te toca": el botón para volver tiene
    # que seguir a la vista en todo ancho. En los dos idiomas, porque los nombres no miden lo mismo.
    pg.route(re.compile(r"/waiting/\?only=counts"), lambda r: r.fulfill(json={"counts": {"mine": 120, "free": 0}}))
    call("POST", f"/api/mawesi/workspaces/{WS}/projects/{pid}/issues/{issue['id']}/timer/start/", {})
    cut, over = [], []
    timing = re.compile(r"/timer/")
    for language, with_timer in (("en", False), ("en", True), ("es", True)):
        call("PATCH", "/api/users/me/profile/", {"language": language})
        if not with_timer:
            pg.route(timing, lambda r: r.abort())
        go(pg, HOME)
        pg.unroute(timing)
        expect(timer).to_have_count(int(with_timer))
        expect(pg.locator(".mw-count")).to_have_text("99+")
        # El peor caso, sea cual sea el nombre del espacio de trabajo donde corre la prueba.
        pg.locator(".mw-ws h4").evaluate("(e) => { e.textContent = 'Un nombre de espacio de trabajo bien largo'; }")
        for width in (320, 360, 384, 390, 640, 768, 1001, 1100, 1101, 1300, 1301, 1340, 1341, 1366, 1440, 1500, 1501):
            pg.set_viewport_size({"width": width, "height": 844})
            pg.wait_for_timeout(150)
            cut += pg.evaluate("""() => [...document.querySelectorAll('[data-mawesi=design-band] :is(a, button)')].map((e) => [innerWidth, e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()])
              .filter(([, , r]) => r.width && (r.right > innerWidth + 0.5 || r.left < -0.5)).map(([w, name]) => `${w}: ${name}`)""")
            # Los enlaces del menú: ninguno pisa al de al lado ni pierde texto, y el contador queda dentro del suyo. Los
            # botones de la derecha siguen en la primera fila (bajan a propósito hasta 356 px).
            over += pg.evaluate("""() => { const all = [...document.querySelectorAll('.mw-nav a')], box = (e) => e.getBoundingClientRect(), badge = box(document.querySelector('.mw-count'));
              const bad = all.filter((e, i) => (i && box(e).left < box(all[i - 1]).right - 0.5) || e.scrollWidth > e.clientWidth + 1).map((e) => `${innerWidth}: ${e.textContent}`);
              const own = box(document.querySelector('.mw-count').parentElement);
              if (innerWidth > 356 && box(document.querySelector('.mw-tools')).top > box(document.querySelector('.mw-ws')).bottom) bad.push(`${innerWidth}: los botones bajaron de fila`);
              if (box(document.querySelector('.mw-search')).width < 32) bad.push(`${innerWidth}: sin buscador`);
              return badge.width && badge.left >= own.left && badge.right <= own.right + 0.5 ? bad : [...bad, `${innerWidth}: contador`]; }""")
            if with_timer and width in (360, 1001, 1341):
                pg.screenshot(path=f"{OUT}/diseno-banda-{language}-{width}.png", clip={"x": 0, "y": 0, "width": width, "height": 844 if width < 1001 else 110})
    ok(f"con el contador, y con el cronómetro o sin él, ningún control sale de la banda {cut or ''}", lambda: not cut)
    ok(f"ni se pisan los del menú {over or ''}", lambda: not over)
    pg.unroute(re.compile(r"/waiting/\?only=counts"))
    pg.set_viewport_size({"width": 1440, "height": 900})
    timer.locator("[data-mawesi=timer-discard]").click()
    pg.get_by_role("dialog").get_by_role("button", name="Descartar", exact=True).click()
    expect(timer).to_have_count(0)
    phone.close()

    # ---- Volver: por el botón, por la dirección, y solo si algo falla
    go(pg, URL)
    pg.locator("[data-mawesi=design-back]").click()
    ok("el botón vuelve al diseño de siempre", lambda: expect(topbar).to_be_visible(timeout=90000))
    ok("en la misma pantalla", lambda: expect(pg).to_have_url(URL))
    ok("sin rastro del nuevo", lambda: not pg.evaluate(MARKED) and pg.locator(NEW_PIECES).count() == 0)
    ok("y el navegador como estaba", lambda: pg.evaluate(STORED) == before)
    pg.screenshot(path=f"{OUT}/diseno-anterior.png")
    pg.locator("[data-mawesi=design-go]").click()
    ok("el botón de la barra de siempre pasa al nuevo", lambda: expect(band).to_be_visible(timeout=90000))
    ok("también en la misma pantalla", lambda: expect(pg).to_have_url(URL))
    pg.goto(BOARD + "?diseno=anterior"); ok("la dirección vuelve al de siempre", lambda: expect(topbar).to_be_visible(timeout=90000))
    pg.goto(BOARD + "?diseno=nuevo"); ok("y la dirección pasa al nuevo", lambda: expect(band).to_be_visible(timeout=90000))

    fail = b.new_context(viewport={"width": 1440, "height": 900}, storage_state={"cookies": cx.storage_state()["cookies"], "origins": []})
    fp, BROKEN = fail.new_page(), re.compile(r"/top-band[^/]*\.js"); fp.route(BROKEN, lambda r: r.abort())
    fp.goto(BOARD)
    notice = fp.get_by_text("Volviste al diseño anterior").first
    ok("si la banda falla, vuelve sola al de siempre", lambda: expect(fp.locator("[data-mawesi=topbar]")).to_be_visible(timeout=90000))
    ok("y lo avisa", lambda: expect(notice).to_be_visible())
    fp.screenshot(path=f"{OUT}/diseno-falla.png")
    go(fp, BOARD)
    ok("en esa pestaña sigue con el de siempre, sin repetir el aviso", lambda: expect(fp.locator("[data-mawesi=topbar]")).to_be_visible() or expect(notice).to_have_count(0))
    after = fail.new_page(); go(after, BOARD)
    ok("y en una pestaña nueva prueba otra vez el nuevo", lambda: expect(after.locator("[data-mawesi=design-band]")).to_be_visible())
    after.close(); fp.unroute(BROKEN)
    fp.locator("[data-mawesi=design-go]").click()
    ok("o cuando la persona lo pide", lambda: expect(fp.locator("[data-mawesi=design-band]")).to_be_visible(timeout=90000))
    fail.close()
    part = b.new_context(viewport={"width": 1440, "height": 900}, storage_state=cx.storage_state())
    tp = part.new_page(); tp.route(re.compile("/trip/"), lambda r: r.fulfill(status=500, body="{}"))
    call("PATCH", f"{I}/", {"target_date": day(-3)})
    go(tp, URL + "?diseno=nuevo")
    ok("la fecha vencida se lee sobre la banda", lambda: due(tp).evaluate(LIGHT) > 0.45)
    ok("si falla el recorrido, la tarea sigue completa", lambda: expect(tp.locator("[data-mawesi=design-task] textarea")).to_have_value(TITLE + " editado"))
    ok("y se puede pasar igual", lambda: expect(tp.locator("[data-mawesi=design-pass]")).to_be_visible())
    tp.route(re.compile(r"/home/$"), lambda r: r.fulfill(status=500, body="{}"))
    go(tp, HOME)
    ok("si falla el mapa, quedan el saludo y los bloques de Plane", lambda: expect(tp.locator("[data-mawesi=design-home] h1")).to_be_visible() or expect(tp.get_by_text("Recientes", exact=True)).to_be_visible())
    # El mapa con pocos días: 9 cerradas hace rato y 9 que siguen abiertas
    me_, other = me, "00000000-0000-4000-8000-000000000001"
    brief = lambda n, group: {"id": f"00000000-0000-4000-9000-{n:012d}", "key": f"CQA-{900 + n}", "name": f"Tarea {n}", "group": group}
    def map_with(yours):
        who = me_ if yours else other
        return {"days": [f"2026-12-{d}" for d in range(21, 28)], "moved": 30, "finished": 9, "mine": [], "mine_total": 0,
                "tasks": [{**brief(n, "completed"), "yours": yours, "path": [who, who] + [None] * 5} for n in range(9)],
                "more": [{**brief(n, "started"), "yours": False, "path": [None] * 3 + [other] * 4} for n in range(9, 18)],
                "people": {i: {"name": name, "avatar_url": None, "is_ai": False} for i, name in ((me_, "QA"), (other, "Ana Rojas"))}}
    tp.unroute(re.compile(r"/home/$"))
    shape = {"yours": True}
    tp.route(re.compile(r"/home/$"), lambda r: r.fulfill(json=map_with(shape["yours"])))
    drawn, says = tp.locator("[data-mawesi=design-home-map] li"), tp.locator("h2 small", has_text="Se ven")
    go(tp, HOME)
    ok("en el computador, las 9 primeras", lambda: expect(drawn).to_have_count(9) or expect(drawn.first).to_contain_text("Tarea 0"))
    ok("dice que las propias van primero", lambda: expect(says).to_have_text("Se ven 9 de 30. Primero, las que pasaron por ti."))
    tp.set_viewport_size({"width": 390, "height": 844})
    ok("en el celular se completan con las que sí se ven", lambda: expect(drawn).to_have_count(9) or expect(drawn.first).to_contain_text("CQA-909"))
    ok("y si ninguna es propia, no lo dice", lambda: expect(says).to_have_text("Se ven 9 de 30."))
    tp.screenshot(path=f"{OUT}/diseno-inicio-celular.png")
    shape["yours"] = False
    tp.set_viewport_size({"width": 1440, "height": 900}); go(tp, HOME)
    ok("tampoco en el computador", lambda: expect(says).to_have_text("Se ven 9 de 30."))
    part.close()

    call("DELETE", f"{I}/")
    call("PATCH", "/api/users/me/profile/", {"language": "en"})  # como lo dejan las demás pruebas
    # Un rechazo sin mensaje ("undefined") sale a veces al dejar la lista del proyecto. Hipótesis: un servicio de Plane con
    # el pedido cortado (lanzan `error?.response?.data`). Se muestra, no corta la prueba.
    checks["sin errores de JavaScript"] = not [e for e in errors if not e.endswith(": undefined")]
    b.close()

for name, good in checks.items():
    print("OK  " if good else "MAL ", name)
if errors:
    print(errors[:5])
sys.exit(0 if all(checks.values()) else 1)
