"""E2E de idioma, etiquetas y celular: login en el idioma del navegador, menús y fechas según el perfil,
casillas de horas con nombre y menú cerrado al entrar desde un celular. También los nombres del menú y los temas de
Ctrl + K en la primera entrada, y que las invitaciones se lean.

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
    for lang, due, side, crumb, own in (("es", "8 ene 2027", "Proyectos", "Elementos de trabajo", ("Campos", "Reglas", "Tablero")), ("en", "Jan 8, 2027", "Projects", "Work items", ("Fields", "Rules", "Board"))):
        call("PATCH", "/api/users/me/profile/", {"language": lang})
        pg.goto(detail, wait_until="domcontentloaded")
        ok(f"fecha_{lang}", lambda: expect(pg.get_by_text(due, exact=True).first).to_be_visible(timeout=20000))
        ok(f"menu_{lang}", lambda: expect(pg.locator("#main-sidebar").get_by_text(side, exact=True).first).to_be_visible())
        ok(f"miga_{lang}", lambda: expect(pg.get_by_role("link", name=crumb).first).to_be_visible())
        pg.screenshot(path=f"{OUT}/idioma-detalle-{lang}.png")
        pg.locator("[data-testid=work-item-due-date-select]").first.click()
        ok(f"calendario_{lang}", lambda: expect(pg.get_by_role("grid").first).to_contain_text("lu" if lang == "es" else "Mo", timeout=8000))
        pg.goto(fields, wait_until="domcontentloaded")
        ok(f"ajustes_{lang}", lambda: [expect(pg.get_by_role("link", name=n, exact=True).first).to_be_visible(timeout=20000) for n in own])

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
        fr.locator("button#extended-sidebar-toggle:visible").first.click(timeout=20000)
        names = lambda: set(fr.locator("a[href*='/mawesi/']").evaluate_all("(all) => all.map((a) => a.textContent.trim())"))
        checks[f"menu_propio_{lang}"] = soon(lambda: names() == OWN[lang]) or print(names()) or False
        fr.keyboard.press("Escape"); fr.keyboard.press("Control+k")
        fr.locator("[cmdk-input]").fill("tema" if lang == "es" else "theme")
        fr.locator("[cmdk-item]").filter(has_text=re.compile("tema|theme", re.I)).first.click()
        ok(f"temas_{lang}", lambda: expect(fr.locator("[cmdk-item]")).to_have_text(THEMES[lang]))
        cx.close()

    # 2c) Las pantallas de invitación tienen fondo propio: el texto no queda sobre el degradado del marco
    for path in ("invitations", "workspace-invitations"):
        pg.goto(f"{BASE}/{path}/", wait_until="domcontentloaded")
        title = pg.get_by_text("No pending invites").or_(pg.get_by_text("This invitation link is not active anymore.")).first
        ok(f"invitacion_{path}", lambda: expect(title).to_be_visible(timeout=20000))
        checks[f"fondo_{path}"] = title.evaluate("""(e) => { for (; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return true; } return false; }""")
        pg.screenshot(path=f"{OUT}/idioma-{path}.png")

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
    ph.get_by_role("button", name=re.compile("sidebar|barra lateral", re.I)).first.click()
    ok("celular_abre", lambda: expect(ph.locator("#main-sidebar")).to_have_attribute("aria-hidden", "false"))
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
