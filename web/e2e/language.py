"""E2E de idioma, etiquetas y celular: login en el idioma del navegador, menús y fechas según el perfil,
casillas de horas con nombre y menú cerrado al entrar desde un celular. También los nombres del menú y los temas de
Ctrl + K en la primera entrada, la búsqueda de Ctrl + K, el saludo del Inicio de siempre, el historial de la tarea, los avisos
y los encabezados que Plane trae en inglés, y que las invitaciones se lean y estén en el idioma de la persona.

Usa el sprint que deja capacity.py en el mismo workspace.

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/language.py <carpeta-capturas>
"""
import os, re, sys, time
from playwright.sync_api import expect, sync_playwright

BASE, OUT = "http://localhost:8088", sys.argv[1]
WS = f"mawesi-qa-{os.environ['RUN']}"
PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Mobile Safari/537.36"
API = """async ([method, url, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
}"""
checks = {}


def ok(name, locator_check):
    """Espera lo que dice `locator_check` (un expect de Playwright) y lo anota, sin cortar la prueba."""
    try:
        locator_check()
        checks[name] = True
    except AssertionError as e:
        checks[name] = False
        print(name, str(e)[:300])


def soon(check, seconds=8):
    end = time.time() + seconds
    while time.time() < end:
        if check():
            return True
        time.sleep(0.3)
    return False


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)

    # 1) Sin sesión ni idioma guardado: manda el navegador
    for lang, locale, title, link in (("es", "es-CO", "Te damos la bienvenida a MWSTASKS.", "Términos del servicio"), ("en", "en-US", "Welcome back to MWSTASKS.", "Terms of Service")):
        cx = b.new_context(viewport={"width": 1440, "height": 900}, locale=locale)
        pg = cx.new_page()
        pg.goto(BASE + "/")
        ok(f"login_{lang}", lambda: (expect(pg.get_by_text(title)).to_be_visible(timeout=20000), expect(pg.get_by_role("link", name=link)).to_be_visible()))
        ok(f"lang_{lang}", lambda: expect(pg.locator("html")).to_have_attribute("lang", re.compile(f"^{lang}")))
        if lang == "es":
            pg.screenshot(path=f"{OUT}/idioma-login.png")
            cx.close()

    # 2) Con sesión manda el perfil, aunque el navegador diga otra cosa
    pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(3500)
    call = lambda method, url, body=None: pg.evaluate(API, [method, url, body])
    pid = next(x["id"] for x in call("GET", f"/api/workspaces/{WS}/projects/")["data"] if x["identifier"] == "CQA")
    issue = call("POST", f"/api/workspaces/{WS}/projects/{pid}/issues/", {"name": "Idioma E2E", "start_date": "2027-01-05", "target_date": "2027-01-08"})["data"]
    detail, fields = f"{BASE}/{WS}/browse/CQA-{issue['sequence_id']}/", f"{BASE}/{WS}/settings/projects/{pid}/mawesi-campos/"
    call("PATCH", f"/api/workspaces/{WS}/projects/{pid}/issues/{issue['id']}/", {"priority": "high", "start_date": None})
    HISTORY = {"es": ("Historial", ["creó la tarea.", "cambió la prioridad a Alta", "quitó la fecha de inicio"]),
               "en": ("Activity", ["created the work item.", "set the priority to high", "removed the start date"])}
    for lang, due, side, crumb, own in (("es", "8 ene 2027", "Proyectos", "Elementos de trabajo", ("Campos", "Reglas", "Tablero")), ("en", "Jan 8, 2027", "Projects", "Work items", ("Fields", "Rules", "Board"))):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        pg.goto(detail, wait_until="domcontentloaded")
        ok(f"fecha_{lang}", lambda: expect(pg.get_by_text(due, exact=True).first).to_be_visible(timeout=20000))
        if (menu := pg.locator("[data-mawesi=design-menu][aria-expanded=false]")).count():  # en el diseño nuevo arranca cerrado
            menu.click()
        ok(f"menu_{lang}", lambda: expect(pg.locator("#main-sidebar").get_by_text(side, exact=True).first).to_be_visible())
        ok(f"miga_{lang}", lambda: expect(pg.get_by_role("link", name=crumb).first).to_be_visible())
        pg.screenshot(path=f"{OUT}/idioma-detalle-{lang}.png")
        story = pg.locator("[data-mawesi-section=activity]").first
        story.get_by_text(HISTORY[lang][0], exact=True).first.click()
        ok(f"historial_{lang}", lambda: [expect(story).to_contain_text(x, timeout=20000) for x in HISTORY[lang][1]])
        story.screenshot(path=f"{OUT}/idioma-historial-{lang}.png")
        pg.locator("[data-testid=work-item-due-date-select]").first.click()
        ok(f"calendario_{lang}", lambda: expect(pg.get_by_role("grid").first).to_contain_text("lu" if lang == "es" else "Mo", timeout=8000))
        pg.goto(fields, wait_until="domcontentloaded")
        ok(f"ajustes_{lang}", lambda: [expect(pg.get_by_role("link", name=n, exact=True).first).to_be_visible(timeout=20000) for n in own])

    # 2a) Los avisos (respuesta simulada: uno de cada clase) y los encabezados de Ciclos, Páginas, una lista y Análisis
    NOTICES = [("state", "updated", "Todo", "Listo", "cambió el estado a Listo.", "updated state to Listo."),
               ("priority", "updated", "none", "high", "cambió la prioridad a Alta.", "updated priority to high."),
               ("target_date", "updated", "", "2027-01-08", "cambió la fecha límite al 8 ene 2027.", "set due date Jan 8, 2027."),
               ("assignees", "updated", "", "Luis", "asignó a Luis.", "added assignee Luis."),
               ("labels", "updated", "Rojo", "", "quitó la etiqueta Rojo.", "removed label Rojo."),
               ("comment", "created", "", "<p>Hola</p>", "comentó Hola.", "commented Hola."),
               ("link", "deleted", "https://example.com", "", "quitó un enlace", "deleted link"),
               ("attachment", "created", "", "foto.png", "adjuntó un archivo en la tarea.", "to the work item."),
               ("None", "created", "", "", "te asignó la tarea.", "the work item and assigned it to you.")]
    me, space = call("GET", "/api/users/me/")["data"], call("GET", f"/api/workspaces/{WS}/")["data"]["id"]
    one = lambda n, field, verb, before, after: {
        "id": f"00000000-0000-4000-8000-{n:012d}", "workspace": space, "project": pid, "sender": "in_app:issue_activities", "created_at": f"2027-01-02T10:{n:02d}:00Z", "read_at": None,
        "archived_at": None, "snoozed_till": None, "is_inbox_issue": False, "is_mentioned_notification": False, "entity_identifier": issue["id"], "entity_name": "issue",
        "triggered_by_details": {"id": me["id"], "display_name": "Ana", "first_name": "Ana", "last_name": "", "avatar_url": "", "is_bot": False},
        "data": {"issue": {"id": issue["id"], "sequence_id": issue["sequence_id"], "identifier": "CQA", "name": f"Aviso {n}", "state_name": "Todo", "state_group": "unstarted"},
                 "issue_activity": {"id": f"00000000-0000-4000-9000-{n:012d}", "actor": me["id"], "field": field, "verb": verb, "old_value": before, "new_value": after, "issue_comment": ""}}}
    inbox = {"results": [one(n, *x[:4]) for n, x in enumerate(NOTICES)], "count": len(NOTICES), "total_count": len(NOTICES), "total_pages": 1,
             "next_cursor": "300:1:0", "prev_cursor": "300:-1:1", "next_page_results": False, "prev_page_results": False, "extra_stats": None, "grouped_by": None, "sub_grouped_by": None}
    pg.route(re.compile(r"/users/notifications/\?"), lambda r: r.fulfill(json=inbox))
    modules = f"/api/workspaces/{WS}/projects/{pid}/modules/"
    listed = (call("GET", modules)["data"] or [None])[0] or call("POST", modules, {"name": "Idioma / Lista"})["data"]
    pages = f"/api/workspaces/{WS}/projects/{pid}/pages/"
    if not call("GET", pages)["data"]:  # sin ninguna página, Plane no dibuja las pestañas
        assert call("POST", pages, {"name": "Idioma", "access": 0, "description_html": "<p></p>"})["status"] == 201
    HEADERS = {"es": [("cycles/", ["Ciclos"]), ("issues/", ["Todos los elementos de trabajo"]), ("pages/", ["Páginas", "Agregar página", "Público", "Privado", "Archivado", "Fecha de modificación"]), (f"modules/{listed['id']}/", ["Mostrar", "Análisis", "Agregar elemento de trabajo"])],
               "en": [("cycles/", ["Cycles"]), ("issues/", ["All work items"]), ("pages/", ["Pages", "Add page", "Public", "Private", "Archived", "Date modified"]), (f"modules/{listed['id']}/", ["Display", "Analytics", "Add work item"])]}
    call("PATCH", f"/api/workspaces/{WS}/projects/{pid}/user-properties/", {"display_filters": {"layout": "list", "group_by": None, "order_by": "sort_order"}})
    for lang, said in (("es", 4), ("en", 5)):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        pg.goto(f"{BASE}/{WS}/notifications/", wait_until="domcontentloaded")
        ok(f"avisos_{lang}", lambda: expect(pg.get_by_text("Aviso 0")).to_be_visible(timeout=20000))
        for x in NOTICES:
            ok(f"aviso_{x[0]}_{lang}", lambda: expect(pg.locator("body")).to_contain_text(re.compile(r"Ana\s+" + re.sub(r"\\? ", r"\\s+", re.escape(x[said])))))
        pg.screenshot(path=f"{OUT}/idioma-avisos-{lang}.png")
        for path, names in HEADERS[lang]:
            pg.goto(f"{BASE}/{WS}/projects/{pid}/{path}", wait_until="domcontentloaded")
            ok(f"encabezado_{path.split('/')[0]}_{lang}", lambda: [expect(pg.locator("main, body").first.get_by_text(n, exact=True).filter(visible=True).first).to_be_visible(timeout=20000) for n in names])
        pg.screenshot(path=f"{OUT}/idioma-lista-{lang}.png")
        pg.goto(f"{BASE}/{WS}/analytics/overview/", wait_until="domcontentloaded")
        ok(f"analisis_{lang}", lambda: [expect(pg.get_by_text(n, exact=True).filter(visible=True).first).to_be_visible(timeout=20000) for n in (("Ciclos", "Páginas", "Vistas") if lang == "es" else ("Cycles", "Pages", "Views"))])
        pg.screenshot(path=f"{OUT}/idioma-analisis-{lang}.png")
        pg.goto(f"{BASE}/{WS}/no-existe/de-verdad/", wait_until="domcontentloaded")
        ok(f"no_encontrada_{lang}", lambda: [expect(pg.get_by_text(n, exact=True)).to_be_visible(timeout=20000) for n in (("No encontramos esta página", "Ir al inicio") if lang == "es" else ("Oops! Something went wrong.", "Go to Home"))])
        pg.screenshot(path=f"{OUT}/idioma-no-encontrada-{lang}.png")
    call("PATCH", f"/api/workspaces/{WS}/projects/{pid}/user-properties/", {"display_filters": {"layout": "list", "group_by": "state", "order_by": "sort_order"}})

    # 2b) Primera entrada desde un navegador sin idioma guardado: los nombres del menú, el "Más" y los temas de Ctrl + K van
    # en el idioma del perfil, aunque el navegador hable otro
    OWN = {"es": {"Te toca", "Horas", "Wiki", "Carga de trabajo"}, "en": {"Your turn", "Hours", "Wiki", "Workload"}}
    THEMES = {"es": ["Preferencia del sistema", "Claro", "Oscuro", "Alto contraste claro", "Alto contraste oscuro", "Tema personalizado"],
              "en": ["System Preference", "Light", "Dark", "Light high contrast", "Dark high contrast", "Custom theme"]}
    for lang, locale in (("es", "en-US"), ("en", "es-CO")):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        cx = b.new_context(viewport={"width": 1440, "height": 900}, locale=locale, storage_state={"cookies": pg.context.storage_state()["cookies"], "origins": []})
        fr = cx.new_page()
        fr.goto(f"{BASE}/{WS}/", wait_until="domcontentloaded")
        ok(f"entrada_{lang}", lambda: expect(fr.locator("html")).to_have_attribute("lang", lang, timeout=20000))
        fr.locator("[data-mawesi=design-menu]").click(timeout=20000)
        fr.locator("#main-sidebar button#extended-sidebar-toggle").click(timeout=20000)
        names = lambda: set(fr.locator("a[href*='/mawesi/']").evaluate_all("(all) => all.filter((a) => !a.closest('[data-mawesi=design-band]')).map((a) => a.textContent.trim())"))
        checks[f"menu_propio_{lang}"] = soon(lambda: names() == OWN[lang]) or print(names()) or False
        fr.keyboard.press("Escape"); fr.keyboard.press("Control+k")
        fr.locator("[cmdk-input]").fill("tema" if lang == "es" else "theme")
        fr.locator("[cmdk-item]").filter(has_text=re.compile("tema|theme", re.I)).first.click()
        ok(f"temas_{lang}", lambda: expect(fr.locator("[cmdk-item]")).to_have_text(THEMES[lang]))
        cx.close()

    # 2b bis) La búsqueda de Ctrl + K y el saludo del Inicio, con el navegador en otro idioma que el perfil. Las opciones van
    # antes que los resultados: "tema" está en "sistema", y "Cambiar tema" quedaba debajo de todas esas tareas. Se mira cuando
    # el servidor ya respondió: antes no hay con qué confundirse.
    extra = [call("POST", f"/api/workspaces/{WS}/projects/{pid}/issues/", {"name": f"Revisar el sistema theme {n}"})["data"]["id"] for n in range(12)]
    SEARCH = {"es": ("tema", "Cambiar tema de la interfaz", 'Resultados de "tema" en el espacio de trabajo:', "Elementos de trabajo"),
              "en": ("theme", "Change interface theme", 'Search results for "theme" in workspace:', "Work items")}
    DAYS = {"es": r"(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo), \d{1,2} [a-z]+\.? \d\d:\d\d", "en": r"[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2} \d\d:\d\d"}
    GREETS = {"es": r"^(Buenos días|Buenas tardes|Buenas noches), ", "en": r"^Good (morning|afternoon|evening), "}
    for lang, locale in (("es", "en-US"), ("en", "es-CO")):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        cx = b.new_context(viewport={"width": 1440, "height": 900}, locale=locale, storage_state={"cookies": pg.context.storage_state()["cookies"], "origins": []})
        fr = cx.new_page()
        term, command, head, group = SEARCH[lang]
        for design in ("anterior", "nuevo"):
            fr.goto(f"{BASE}/{WS}/?diseno={design}", wait_until="networkidle")
            if design == "anterior":
                hello = fr.locator("[data-mawesi=home-greeting]")
                ok(f"saludo_{lang}", lambda: expect(hello.locator("h2")).to_have_text(re.compile(GREETS[lang]), timeout=20000))
                ok(f"fecha_saludo_{lang}", lambda: expect(hello.locator("h5")).to_contain_text(re.compile(DAYS[lang])))
            for where in ("ventana", "barra"):
                if where == "ventana":
                    fr.keyboard.press("Control+k"); box = fr.get_by_role("dialog"); box.locator("[cmdk-input]").fill(term)
                else:
                    top = fr.locator("[data-mawesi=topbar], [data-mawesi=design-band]"); box = top.locator("[cmdk-root]")
                    top.locator("input:visible").first.click(); fr.keyboard.type(term)
                name = f"{where}_{design}_{lang}"
                found = box.locator("[cmdk-item]").filter(has_text="Revisar el sistema")
                ok(f"busqueda_{name}", lambda: [expect(found.nth(5)).to_be_attached(timeout=20000), expect(box.get_by_text(head)).to_be_attached(), expect(box.locator("[cmdk-group-heading]").last).to_have_text(group)])
                ok(f"opcion_primero_{name}", lambda: [expect(box.locator("[cmdk-item]").first).to_have_text(command), expect(box.locator("[cmdk-item]").first).to_be_in_viewport()])
                fr.screenshot(path=f"{OUT}/idioma-busqueda-{name}.png")
                fr.keyboard.press("Escape"); fr.keyboard.press("Escape")
        cx.close()
    for issue_id in extra:
        call("DELETE", f"/api/workspaces/{WS}/projects/{pid}/issues/{issue_id}/")

    # 2c) Pantallas de invitación, también con el navegador en otro idioma que el perfil: textos en el idioma del perfil y fondo
    # propio (sin él, el texto queda sobre el degradado del marco). Las invitaciones son respuestas simuladas: no se invita a nadie
    GUEST = {"id": "00000000-0000-4000-8000-000000000001", "email": "qa@mawesi.local", "role": 15, "accepted": False, "responded_at": None,
             "workspace": {"id": "00000000-0000-4000-8000-000000000002", "name": "Equipo de compras", "slug": "equipo-de-compras", "logo_url": None}}
    LINK = f"workspace-invitations/?invitation_id={GUEST['id']}&slug=equipo-de-compras&token=x"
    HELP = {"es": "organizas el trabajo de tu equipo en MWSTASKS.", "en": "in your MWSTASKS account."}
    SCREENS = {
        "es": [("pendiente", LINK, {}, ["Te invitaron a Equipo de compras", HELP["es"], "Aceptar", "Ignorar"]),
               ("aceptada", LINK, {"accepted": True, "responded_at": "2027-01-02T10:00:00Z"}, ["Ya formas parte de Equipo de compras", HELP["es"], "Ir al inicio"]),
               ("vencida", "workspace-invitations/", {}, ["Este enlace de invitación ya no está activo.", HELP["es"], "Ir al inicio", "Dar una estrella a Plane en GitHub", "Unirse a la comunidad de Plane", "O empezar con un proyecto vacío"]),
               ("lista", "invitations/", {}, ["Únete a un espacio de trabajo", "Equipo de compras", "Miembro", "Aceptar y unirse", "Ir a inicio"])],
        "en": [("pendiente", LINK, {}, ["You have been invited to Equipo de compras", HELP["en"], "Accept", "Ignore"]),
               ("lista", "invitations/", {}, ["Join a workspace", "Member", "Accept & Join"])],
    }
    OWN_BACKGROUND = """(e) => { for (; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return true; } return false; }"""
    # Plane admite 30 cargas por minuto por IP: estas pantallas reciben una copia de la respuesta
    instance = pg.request.get(f"{BASE}/api/instances/").json()

    def invitation_screen(cx, name, path, changes, texts):
        sc = cx.new_page()
        sc.route("**/api/instances/", lambda r: r.fulfill(json=instance))
        sc.route("**/api/users/me/workspaces/invitations/", lambda r: r.fulfill(json=[GUEST]))
        sc.route("**/api/workspaces/equipo-de-compras/invitations/**", lambda r: r.fulfill(json={**GUEST, **changes}))
        sc.goto(f"{BASE}/{path}", wait_until="domcontentloaded")
        ok(f"invitacion_{name}", lambda: [expect(sc.get_by_text(x, exact=x[0].isupper())).to_be_visible(timeout=20000) for x in texts])
        checks[f"fondo_{name}"] = sc.get_by_text(texts[0]).first.evaluate(OWN_BACKGROUND)
        sc.screenshot(path=f"{OUT}/idioma-invitacion-{name}.png")
        sc.close()

    for lang, locale in (("es", "en-US"), ("en", "es-CO")):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        cx = b.new_context(viewport={"width": 1280, "height": 800}, locale=locale, storage_state={"cookies": pg.context.storage_state()["cookies"], "origins": []})
        for name, path, changes, texts in SCREENS[lang]:
            invitation_screen(cx, f"{name}_{lang}", path, changes, texts)
        cx.close()
    # Sin sesión, como llega quien abre el enlace del correo por primera vez: manda el navegador
    cx = b.new_context(viewport={"width": 1280, "height": 800}, locale="es-CO")
    invitation_screen(cx, "sin_sesion", "workspace-invitations/", {}, ["Este enlace de invitación ya no está activo.", "Ir al inicio"])
    cx.close()

    # 3) Cada casilla de horas de Capacidad dice de quién es
    pg.goto(f"{BASE}/{WS}/projects/{pid}/mawesi-capacidad/", wait_until="domcontentloaded")
    boxes = pg.locator("input[name^='hours-']")
    ok("capacidad_con_nombre", lambda: expect(boxes.first).to_have_attribute("aria-label", re.compile(r".+: .+"), timeout=20000))
    checks["capacidad_todas"] = boxes.count() > 0 and boxes.evaluate_all("els => els.every((e) => e.getAttribute('aria-label'))")

    # 4) Celular: al entrar, el menú está cerrado y el título ocupa la pantalla; el botón lo abre
    phone = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, user_agent=PHONE, storage_state=pg.context.storage_state())
    ph = phone.new_page()
    ph.goto(detail, wait_until="domcontentloaded")
    ph.evaluate("localStorage.removeItem('app_sidebar_collapsed')")
    for n in (1, 2):
        ph.goto(detail, wait_until="domcontentloaded")
        ok(f"celular_cerrado_{n}", lambda: (expect(ph.get_by_role("link", name="CQA-").or_(ph.get_by_text(f"CQA-{issue['sequence_id']}")).first).to_be_attached(timeout=20000), expect(ph.locator("#main-sidebar")).to_have_attribute("aria-hidden", "true")))
    ph.screenshot(path=f"{OUT}/idioma-celular.png")
    ph.locator("[data-mawesi=design-menu]").click()
    ok("celular_abre", lambda: expect(ph.locator("#main-sidebar")).to_have_attribute("aria-hidden", "false"))
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
