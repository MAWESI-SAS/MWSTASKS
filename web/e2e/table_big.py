"""E2E de la Tabla con muchas tareas: solo se dibujan las que se ven, pero buscar, ordenar, marcar y exportar trabajan sobre
todas; lista, búsqueda y orden siguen ahí al abrir una tarea y volver; un texto a medio escribir no se pierde al desplazar.
Con más tareas que el tope del servidor, la búsqueda las encuentra igual.
Las tareas las inventa la prueba (responde ella el pedido de la Tabla): crear cientos por la API tardaría minutos.

Uso: RUN=<id> CHROME=<ruta-opcional> python3 web/e2e/table_big.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>, proyecto CQA).
"""
import json, os, re, sys, time
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import expect, sync_playwright

BASE, OUT, RUN = "http://localhost:8088", sys.argv[1], os.environ.get("RUN", "1")
WS, TOTAL, FIELDS, MULTI = f"mawesi-qa-{RUN}", 865, 18, 16  # MULTI: el campo de selección múltiple
API = """async ([method, path, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1]
    || (await (await fetch('/auth/get-csrf-token/', {credentials: 'include'})).json()).csrf_token;
  const r = await fetch(path, {method, credentials: 'include',
    headers: {'Content-Type': 'application/json', 'X-CSRFToken': csrf}, body: body ? JSON.stringify(body) : undefined});
  return {status: r.status, data: await r.json().catch(() => null)};
}"""
checks = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.goto(BASE + "/"); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(4000)
    call = lambda *a: pg.evaluate(API, list(a) + [None] * (3 - len(a)))
    pid = next(x["id"] for x in call("GET", f"/api/workspaces/{WS}/projects/")["data"] if x["identifier"] == "CQA")
    base = f"/api/workspaces/{WS}/projects/{pid}"
    # Una tarea real, para abrirla y volver; el resto son copias con otro código.
    real = call("POST", f"{base}/issues/", {"name": f"Real entre muchas {int(time.time())}"})["data"]
    table = call("GET", f"/api/mawesi/workspaces/{WS}/projects/{pid}/table/")["data"]
    row = next(r for r in table["rows"] if r["id"] == real["id"])
    first = row["sequence_id"]
    fields = [{"id": f"00000000-0000-4000-8000-{i:012d}", "name": f"Campo {i}", "type": "text", "options": []} for i in range(FIELDS)]
    fields[MULTI].update(type="multi_select", options=[{"id": f"00000000-0000-4000-a000-{i:012d}", "name": f"Opción {i}", "color": ""} for i in range(8)])
    rows = [row] + [{**row, "id": f"00000000-0000-4000-9000-{i:012d}", "sequence_id": first + i, "name": f"Copia {i:04d}" + " con un nombre largo que ocupa más de dos renglones en la columna" * (i % 3),
                     "minutes": i, "values": {}} for i in range(1, TOTAL)]
    old = {**row, "id": "00000000-0000-4000-9000-999999999999", "sequence_id": 1, "name": "Vieja que no entra"}
    state = {"truncated": False, "searches": []}

    def answer(route):
        search = parse_qs(urlparse(route.request.url).query).get("search", [""])[0]
        if search:
            state["searches"].append(search)
        shown = [r for r in [*rows, old] if search in r["name"].lower()] if search else rows
        route.fulfill(json={**table, "rows": shown[::-1], "properties": fields, "truncated": state["truncated"] and not search})

    pg.route(re.compile(r"/projects/[^/]+/table/"), answer)
    drawn = pg.locator("[data-mawesi=table-row]")
    count = pg.locator("[data-mawesi=table-count]")
    box = pg.locator("[data-mawesi=table] table").locator("..")
    find = pg.locator("input[name=search]")
    scroll = lambda **to: (box.evaluate("(el, to) => el.scrollTo(to)", to), pg.wait_for_timeout(400))

    # 1. Se dibujan pocas filas y pocas columnas; el número es el de todas
    pg.goto(f"{BASE}/{WS}/projects/{pid}/mawesi-tabla/")
    expect(count).to_contain_text(str(TOTAL), timeout=30000)
    pg.wait_for_timeout(800)
    checks["pocas_filas"] = 10 <= drawn.count() <= 40
    checks["pocas_columnas"] = drawn.first.locator("[data-mawesi-field]").count() <= 4
    tall = drawn.evaluate_all("rows => rows.map(r => r.getBoundingClientRect().height)")
    checks["filas_iguales"] = set(tall) == {40}  # de eso sale qué filas se dibujan: con nombres de 1, 2 y 3 renglones
    checks["filas_para_lectores"] = pg.locator("[data-mawesi=table] table").get_attribute("aria-rowcount") == str(TOTAL + 1)
    due = drawn.first.locator("[data-mawesi=cell-due] button")
    ink = lambda: due.evaluate("el => getComputedStyle(el).color")
    quiet = ink(); due.hover(); pg.wait_for_timeout(400)  # el color cambia con una transición
    checks["sin_fecha_no_pone_texto"] = re.search(r"(, 0\)|/ 0\))$", quiet) is not None and ink() != quiet
    pg.screenshot(path=f"{OUT}/table-big.png")

    # 2. Al final de todo está la última tarea y el último campo, y el encabezado queda sobre su columna
    scroll(top=10**6, left=10**6)
    expect(drawn.last).to_contain_text(row["name"])
    cell = drawn.last.locator(f'[data-mawesi-field="Campo {FIELDS - 1}"]')
    expect(cell).to_be_visible()
    head = pg.locator("th", has_text=re.compile(f"^Campo {FIELDS - 1}$"))
    checks["columna_bajo_su_titulo"] = abs(head.bounding_box()["x"] - cell.bounding_box()["x"]) < 1
    pg.screenshot(path=f"{OUT}/table-big-end.png")

    # La lista de opciones de la última fila se abre a la vista, no debajo del borde
    drawn.last.locator("[data-mawesi=cell-prop-multi_select] button").click()
    expect(drawn.last.get_by_text("Opción 7")).to_be_in_viewport()
    pg.mouse.click(700, 100)

    # 3. Un texto a medio escribir sigue ahí aunque su fila y su columna salgan de la vista
    cell.locator("input").fill("a medio escribir")
    scroll(top=0, left=0)
    checks["sigue_escrito"] = pg.locator('input[data-mawesi-input="text"]:focus').input_value() == "a medio escribir"
    pg.keyboard.press("Escape")

    # 4. Los campos tienen nombre para un lector de pantalla
    checks["todo_con_nombre"] = pg.locator("[data-mawesi=table]").evaluate("""el => [...el.querySelectorAll('select, input, button')]
        .filter(x => !(x.getAttribute('aria-label') || x.textContent.trim() || x.labels?.length || x.title)).length""") == 0

    # 5. Marcar todas marca también las que no están dibujadas
    pg.locator("[data-mawesi=table-select-all]").check()
    checks["marca_todas"] = str(TOTAL) in pg.locator("[data-mawesi=table-bulk]").inner_text()
    pg.locator("[data-mawesi=table-bulk-clear]").click()

    # 6. Buscar y ordenar, abrir la tarea apenas se escribe y volver: sigue todo
    pg.locator("th button", has_text=re.compile("^(Horas|Time)$")).click()
    expect(pg.locator("th[aria-sort=ascending]")).to_have_count(1)
    find.fill("real entre")
    expect(drawn).to_have_count(1)
    drawn.first.locator("a").click()
    pg.wait_for_url("**/browse/**", timeout=15000)
    pg.go_back()
    expect(find).to_have_value("real entre", timeout=15000)
    expect(count).to_have_text(re.compile(r"^\s*1 "), timeout=15000)
    checks["vuelve_igual"] = pg.locator("th[aria-sort=ascending]").inner_text().strip() in ("Horas", "Time")

    # 7. No entraron todas: busca el servidor, y espera a que se deje de escribir
    state["truncated"] = True
    pg.goto(f"{BASE}/{WS}/projects/{pid}/mawesi-tabla/")
    expect(count).to_contain_text(str(TOTAL), timeout=30000)
    find.press_sequentially("vieja que", delay=60)
    expect(drawn).to_have_count(1, timeout=15000)
    checks["encuentra_la_vieja"] = "Vieja que no entra" in drawn.first.inner_text()
    checks["un_solo_pedido"] = state["searches"] == ["vieja que"]
    find.fill("")
    expect(count).to_contain_text(str(TOTAL), timeout=15000)

    call("DELETE", f"{base}/issues/{real['id']}/")
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
