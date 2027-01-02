"""E2E del detalle de la tarea: descripción entera, enlaces a adjuntos y comentarios, miniaturas, campos vacíos plegados,
menú "⋯" y un solo desplazamiento en la columna derecha. En la página, en la vista rápida y en el celular.

Uso: RUN=<run> CHROME=<ruta-opcional> python3 web/e2e/detail.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>, proyecto CQA).
"""
import os, re, struct, sys, time, zlib
from playwright.sync_api import expect, sync_playwright

BASE, OUT = "http://localhost:8088", sys.argv[1]
WS = f"mawesi-qa-{os.environ['RUN']}"
TITLE = f"Detalle E2E {int(time.time())}"
FIELDS = ["Detalle Uno", "Detalle Dos", "Detalle Tres"]
API = """async ([method, url, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
}"""
# Elementos de la columna que se desplazan: tiene que haber uno solo, la columna misma.
SCROLLERS = """(el) => [el, ...el.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length"""
# Un texto puede estar "visible" para Playwright y a la vez tapado por un recuadro con altura máxima.
UNCUT = """(el) => { const bottom = el.getBoundingClientRect().bottom;
  for (let p = el.parentElement; p && !/auto|scroll/.test(getComputedStyle(p).overflowY); p = p.parentElement)
    if (getComputedStyle(p).overflowY === 'hidden' && p.getBoundingClientRect().bottom < bottom - 1) return false;
  return true; }"""
checks = {}


def ok(name, check):
    """Corre `check` (expect de Playwright, o algo que devuelve verdadero o falso) y lo anota sin cortar la prueba."""
    try:
        checks[name] = check() is not False
    except AssertionError as e:
        checks[name] = False
        print(name, str(e)[:400])


def png(name, rgb, w=640, h=400):
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    rows = (b"\0" + bytes(rgb) * w) * h
    body = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")
    return {"name": name, "mimeType": "image/png", "buffer": body}


FILES = [
    {"name": "acta.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4\n%%EOF"},
    png("antes.png", (40, 70, 160)),
    png("despues.png", (30, 140, 90)),
]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    cx = b.new_context(viewport={"width": 1440, "height": 700})
    pg = cx.new_page()
    pg.goto(BASE + "/"); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(4000)
    call = lambda method, url, body=None: pg.evaluate(API, [method, url, body])
    call("PATCH", "/api/users/me/profile/", {"language": "es"})
    pid = next(x["id"] for x in call("GET", f"/api/workspaces/{WS}/projects/")["data"] if x["identifier"] == "CQA")
    base, ext = f"/api/workspaces/{WS}/projects/{pid}", f"/api/mawesi/workspaces/{WS}/projects/{pid}"
    have = {x["name"] for x in call("GET", f"{ext}/properties/")["data"]}
    for name in FIELDS:
        if name not in have:
            call("POST", f"{ext}/properties/", {"name": name, "type": "text"})
    call("POST", f"{ext}/templates/", {"name": f"Plantilla {TITLE}", "subtasks": [{"name": "Diseño"}]})
    text = "".join(f"<p>Párrafo {i} de una descripción larga, para comprobar que se ve entera.</p>" for i in range(1, 25)) + "<p>Final de la descripción.</p>"
    issue = call("POST", f"{base}/issues/", {"name": TITLE, "description_html": text})["data"]
    for i in (1, 2, 3):
        assert call("POST", f"{base}/issues/{issue['id']}/comments/", {"comment_html": f"<p>Comentario {i}</p>"})["status"] == 201
    url = f"{BASE}/{WS}/browse/CQA-{issue['sequence_id']}/"

    # 0. Adjuntos por la pantalla, como los sube una persona
    pg.goto(url, wait_until="domcontentloaded")
    files = f"/api/assets/v2/workspaces/{WS}/projects/{pid}/issues/{issue['id']}/attachments/"
    for n, f in enumerate(FILES, 1):
        pg.locator("input[type=file]").first.set_input_files(f)
        for _ in range(40):
            if len(call("GET", files)["data"]) == n:
                break
            pg.wait_for_timeout(500)
    assert len(call("GET", files)["data"]) == len(FILES), "no subieron los adjuntos"

    # 1. Página: descripción entera, comentarios primero y enlaces que cuentan bien
    pg.goto(url, wait_until="domcontentloaded")
    side, links = pg.locator("[data-mawesi=sidebar-panel]"), pg.locator("[data-mawesi=detail-links]").first
    last = pg.get_by_text("Final de la descripción.").first
    ok("adjuntos_contados", lambda: expect(links.locator("[data-mawesi=to-attachments]")).to_have_text("3 adjuntos", timeout=20000))
    ok("comentarios_contados", lambda: expect(links.locator("[data-mawesi=to-comments]")).to_have_text("3 comentarios", timeout=20000))
    ok("descripcion_entera", lambda: (expect(last).to_be_visible(), last.evaluate(UNCUT))[1] and pg.get_by_text(re.compile("^(Mostrar todo|Mostrar más|Ver más)$")).count() == 0)
    activity = pg.locator("[data-mawesi-section=activity]").first
    ok("abre_en_comentarios", lambda: (expect(activity.get_by_text("Comentario 1", exact=True)).to_be_visible(timeout=15000), expect(activity.get_by_text("Comentarios 3")).to_be_visible()))
    links.locator("[data-mawesi=to-comments]").click()
    ok("lleva_a_comentarios", lambda: expect(activity).to_be_in_viewport(timeout=8000))
    activity.get_by_text("Historial", exact=True).click()
    ok("historial_sin_comentarios", lambda: expect(activity.get_by_text("Comentario 1", exact=True)).to_have_count(0, timeout=8000))
    links.locator("[data-mawesi=to-comments]").click()
    ok("vuelve_a_la_pestana_comentarios", lambda: expect(activity.get_by_text("Comentario 1", exact=True)).to_be_visible(timeout=8000))
    links.locator("[data-mawesi=to-attachments]").click()
    ok("lleva_a_adjuntos", lambda: expect(pg.locator("[data-mawesi-section=attachments]").first).to_be_in_viewport(timeout=8000))

    # 2. Miniaturas: las dos imágenes primero, el PDF en su fila; se abren en grande y se borran
    tiles = pg.locator("[data-mawesi-section=attachments] [data-mawesi=attachment-tile]")
    ok("dos_miniaturas", lambda: expect(tiles).to_have_count(2, timeout=10000))
    ok("la_imagen_se_ve", lambda: bool(pg.wait_for_function("(el) => el.complete && el.naturalWidth > 0", arg=tiles.first.locator("img").element_handle(), timeout=15000)))
    pg.screenshot(path=f"{OUT}/detalle-adjuntos.png")
    preview = pg.locator("[data-mawesi=attachment-preview]")
    tiles.first.click()
    ok("abre_en_grande", lambda: expect(preview).to_be_visible(timeout=8000))
    pg.keyboard.press("Escape")
    ok("cierra_con_escape", lambda: expect(preview).to_have_count(0, timeout=8000))
    tiles.first.hover(); pg.locator("[data-mawesi=attachment-menu]").first.click(); pg.locator("[data-mawesi=attachment-delete]").click()
    pg.get_by_role("button", name=re.compile("^(Eliminar|Borrar|Delete)$")).last.click()
    ok("borra_una", lambda: expect(tiles).to_have_count(1, timeout=10000))
    ok("cuenta_de_nuevo", lambda: expect(links.locator("[data-mawesi=to-attachments]")).to_have_text("2 adjuntos", timeout=10000))

    # 3. Columna derecha: sin barra propia (la tarea se desplaza entera, ver design.py) y los vacíos plegados, con el número justo
    total = len(call("GET", f"{ext}/properties/")["data"])
    drawn, toggle = side.locator("[data-mawesi-field]:not([data-mawesi-field=__type])"), side.locator("[data-mawesi=fields-toggle]")
    ok("numero_de_vacios", lambda: expect(toggle).to_contain_text(str(total)) or drawn.count() == 0)
    ok("sin_barra_propia", lambda: side.evaluate(SCROLLERS) == 0)
    toggle.click()
    ok("muestra_los_vacios", lambda: expect(drawn).to_have_count(total))
    box = side.locator(f'[data-mawesi-field="{FIELDS[0]}"] input')
    box.fill("listo"); box.press("Enter")
    toggle.click()
    ok("pliega_menos_el_que_tiene_valor", lambda: expect(drawn).to_have_count(1, timeout=8000))
    box.fill(""); box.press("Enter"); pg.wait_for_timeout(800)
    ok("el_que_se_vacia_no_desaparece", lambda: expect(drawn).to_have_count(1))
    pg.screenshot(path=f"{OUT}/detalle-pagina.png")

    # 4. Menú "⋯": en la página y en la vista rápida
    side.locator("[data-mawesi=detail-menu]").click()
    pg.locator("[data-mawesi=template-subtasks]").click()
    ok("subtareas_de_plantilla", lambda: expect(pg.locator("[data-mawesi=template-dialog]")).to_be_visible(timeout=8000))
    pg.keyboard.press("Escape")
    # Los campos se retienen hasta abrir el menú: al llegar, el menú tiene que seguir abierto
    held, late = [], re.compile(r"/api/mawesi/.*/(properties|types)/$")
    pg.route(late, lambda r: held.append(r))
    pg.goto(f"{BASE}/{WS}/projects/{pid}/issues/", wait_until="domcontentloaded")
    pg.locator(f"#issue-{issue['id']}").get_by_text(TITLE).click(timeout=20000)
    peek = pg.locator("[data-mawesi=peek-panel]")
    ok("vista_rapida", lambda: expect(peek).to_be_visible(timeout=15000))
    ok("enlaces_en_vista_rapida", lambda: expect(pg.locator("[data-mawesi=to-comments]").first).to_have_text("3 comentarios", timeout=10000))
    peek.locator("[data-mawesi=detail-menu]").click()
    repeat = pg.locator("[data-mawesi=recurrence-set]")
    ok("menu_antes_que_los_campos", lambda: (expect(repeat).to_be_visible(timeout=8000), expect(peek.locator("[data-mawesi=properties-panel]")).to_have_count(0)) and len(held) > 0)
    for r in held:
        r.continue_()
    pg.unroute(late)
    ok("menu_sigue_abierto_con_los_campos", lambda: (expect(peek.locator("[data-mawesi=properties-panel]")).to_be_visible(timeout=10000), pg.wait_for_timeout(500), expect(repeat).to_be_visible()))
    if not repeat.is_visible():
        peek.locator("[data-mawesi=detail-menu]").click()
    repeat.click()
    dialog = pg.locator("[data-mawesi=recurrence-dialog]")
    ok("repetir_en_vista_rapida", lambda: (expect(dialog).to_be_visible(timeout=8000), expect(peek).to_be_visible()))
    pg.keyboard.press("Escape")
    ok("la_vista_rapida_sigue_abierta", lambda: (expect(dialog).to_have_count(0, timeout=8000), expect(peek).to_be_visible()))
    pg.screenshot(path=f"{OUT}/detalle-vista-rapida.png")

    # 5. Celular: nada se sale de la pantalla y están las mismas piezas. La columna va dentro de la página (peek-panel);
    # la lateral también existe, pero Plane la deja guardada fuera de la vista.
    phone = b.new_context(viewport={"width": 390, "height": 844}, storage_state=cx.storage_state(), is_mobile=True, has_touch=True).new_page()
    phone.goto(url, wait_until="domcontentloaded")
    ok("celular_panel", lambda: expect(phone.locator("[data-mawesi=peek-panel]")).to_be_visible(timeout=20000))
    ok("celular_enlaces", lambda: expect(phone.locator("[data-mawesi=to-comments]").first).to_be_visible(timeout=10000))
    ok("celular_sin_desborde", lambda: phone.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-mawesi=peek-panel] *, [data-mawesi=detail-links] *, [data-mawesi-section=attachments] *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1)"))
    phone.screenshot(path=f"{OUT}/detalle-celular.png")
    call("PATCH", "/api/users/me/profile/", {"language": "en"})  # como lo dejan las demás pruebas
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
