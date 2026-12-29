"""E2E de editar desde la Tabla: estado, prioridad, vencimiento y un campo propio sin abrir la tarea; persiste al recargar.
También el cambio en grupo: se marcan 2 de 3 tareas con las casillas y solo esas cambian prioridad, responsable,
lista y estado (con historial).

Uso: RUN=<id> CHROME=<ruta-opcional> python3 web/e2e/table.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>, proyecto CQA).
"""
import json, os, re, sys, time
from playwright.sync_api import expect, sync_playwright

BASE, OUT, RUN = "http://localhost:8088", sys.argv[1], os.environ.get("RUN", "1")
WS = f"mawesi-qa-{RUN}"
FIELD = "Cliente Tabla E2E"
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
    pg = b.new_page(viewport={"width": 1600, "height": 900})
    pg.goto(BASE + "/"); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(4000)
    call = lambda *a: pg.evaluate(API, list(a) + [None] * (3 - len(a)))
    pid = next(x["id"] for x in call("GET", f"/api/workspaces/{WS}/projects/")["data"] if x["identifier"] == "CQA")
    base = f"/api/workspaces/{WS}/projects/{pid}"
    pbase = f"/api/mawesi/workspaces/{WS}/projects/{pid}/properties/"
    prop = next((x for x in call("GET", pbase)["data"] if x["name"] == FIELD), None) or call("POST", pbase, {"name": FIELD, "type": "text"})["data"]
    name = f"Editar en tabla {int(time.time())}"
    issue = call("POST", f"{base}/issues/", {"name": name})["data"]
    target = next(s for s in call("GET", f"{base}/states/")["data"] if s["group"] == "started")

    pg.goto(f"{BASE}/{WS}/projects/{pid}/mawesi-tabla/", wait_until="networkidle"); pg.wait_for_timeout(2500)
    pg.locator("input[name=search]").fill(name)
    row = pg.locator("[data-mawesi=table-row]", has_text=name)
    expect(row).to_have_count(1, timeout=10000)

    def choose(text):
        """Selector de Plane abierto: elige la opción con ese texto."""
        option = pg.get_by_role("option", name=text).first
        expect(option).to_be_visible(timeout=10000)
        option.click()

    def pick(cell, text):
        row.locator(f"[data-mawesi={cell}] button").first.click()
        choose(text)
        pg.wait_for_timeout(800)

    # 1. Estado y prioridad con los selectores de Plane
    pick("cell-state", target["name"])
    pick("cell-priority", "Urg")
    # 2. Vencimiento: el día 15 del mes que muestra el calendario
    row.locator("[data-mawesi=cell-due] button").first.click()
    pg.locator("[role=gridcell]:not([data-outside]) button").filter(has_text=re.compile("^15$")).click()
    pg.wait_for_timeout(800)
    pg.keyboard.press("Escape")
    # 3. Campo propio de texto: se guarda con Enter
    show_field = lambda: pg.locator("th", has_text=FIELD).scroll_into_view_if_needed()  # solo se dibujan las columnas a la vista
    show_field()
    cell = row.locator(f'[data-mawesi=cell-prop-text][data-mawesi-field="{FIELD}"]')
    cell.locator("input").fill("Tecnoquímicas")
    cell.locator("input").press("Enter")
    pg.wait_for_timeout(1500)
    pg.screenshot(path=f"{OUT}/table-edit.png")

    got = call("GET", f"{base}/issues/{issue['id']}/")["data"]
    values = call("GET", f"/api/mawesi/workspaces/{WS}/projects/{pid}/issues/{issue['id']}/property-values/")["data"]
    checks["estado"] = got["state_id"] == target["id"]
    checks["prioridad"] = got["priority"] == "urgent"
    checks["vencimiento"] = bool(got.get("target_date")) and got["target_date"].endswith("-15")
    checks["campo_propio"] = values.get(prop["id"]) == "Tecnoquímicas"
    for _ in range(10):  # Plane escribe el historial en segundo plano
        # Igual que la web de Plane: sin activity_type su vista falla (bug de Plane, ordena objetos como dict).
        hist = json.dumps(call("GET", f"{base}/issues/{issue['id']}/history/?activity_type=issue-property")["data"])
        if '"field": "state"' in hist and '"field": "priority"' in hist:
            break
        time.sleep(1)
    checks["historial"] = '"field": "state"' in hist and '"field": "priority"' in hist

    # 4. Al recargar sigue igual
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(2500)
    pg.locator("input[name=search]").fill(name)
    row = pg.locator("[data-mawesi=table-row]", has_text=name)
    show_field()
    checks["persiste"] = target["name"] in row.locator("[data-mawesi=cell-state]").inner_text() \
        and row.locator(f'[data-mawesi=cell-prop-text][data-mawesi-field="{FIELD}"] input').input_value() == "Tecnoquímicas"

    # 5. Cambio en grupo: marcar 2 de 3 tareas y cambiarles prioridad, responsable, lista y estado desde la barra
    tag = f"Grupo tabla {int(time.time())}"
    group = [call("POST", f"{base}/issues/", {"name": f"{tag} {i}"})["data"] for i in range(3)]
    done = next(s for s in call("GET", f"{base}/states/")["data"] if s["group"] == "completed")
    me = call("GET", "/api/users/me/")["data"]
    lst = call("POST", f"{base}/modules/", {"name": f"E2E Grupo / Lista {tag[-6:]}"})["data"]
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(2500)  # la Tabla no vuelve a pedir sola
    pg.locator("input[name=search]").fill(tag)
    rows = pg.locator("[data-mawesi=table-row]", has_text=tag)
    expect(rows).to_have_count(3, timeout=10000)
    bar = pg.locator("[data-mawesi=table-bulk]")
    checks["grupo_sin_barra"] = bar.count() == 0
    pg.locator("[data-mawesi=table-select-all]").check()
    checks["grupo_marcar_todas"] = "3" in bar.inner_text()
    pg.locator("[data-mawesi=table-select-all]").uncheck()

    def mark():
        for g in group[:2]:
            pg.locator("[data-mawesi=table-row]", has_text=g["name"]).locator("[data-mawesi=table-select]").check()

    def menu(which, text):
        mark()
        bar.locator(f"[data-mawesi={which}] button").click()
        choose(text)
        expect(bar).to_have_count(0, timeout=15000)  # sin errores la marca se limpia

    mark()
    checks["grupo_cuenta"] = "2" in bar.inner_text()
    pg.locator("[data-mawesi=table-select-all]").uncheck()
    menu("table-bulk-priority", "High")
    menu("table-bulk-assignee", me["display_name"])
    mark()
    bar.locator("[data-mawesi=table-bulk-list]").select_option(lst["id"])
    expect(bar).to_have_count(0, timeout=15000)
    menu("table-bulk-state", done["name"])
    pg.screenshot(path=f"{OUT}/table-bulk.png")
    got = [call("GET", f"{base}/issues/{g['id']}/")["data"] for g in group]
    checks["grupo_estado"] = all(x["state_id"] == done["id"] for x in got[:2])
    checks["grupo_prioridad"] = all(x["priority"] == "high" for x in got[:2])
    checks["grupo_responsable"] = all(me["id"] in x["assignee_ids"] for x in got[:2])
    checks["grupo_lista"] = all(x["module_ids"] == [lst["id"]] for x in got[:2])
    checks["grupo_no_marcada"] = got[2]["state_id"] == group[2]["state_id"] and got[2]["priority"] == group[2]["priority"] \
        and not got[2]["module_ids"] and me["id"] not in got[2]["assignee_ids"]
    for _ in range(10):
        hist = json.dumps(call("GET", f"{base}/issues/{group[0]['id']}/history/?activity_type=issue-property")["data"])
        if all(f'"field": "{f}"' in hist for f in ("state", "priority", "assignees", "modules")):
            break
        time.sleep(1)
    checks["grupo_historial"] = all(f'"field": "{f}"' in hist for f in ("state", "priority", "assignees", "modules"))

    # 6. Con la Tabla abierta de antes, otra persona pone la tarea en una lista: al moverla queda solo en la elegida
    old = call("POST", f"{base}/issues/", {"name": f"{tag} viejo"})["data"]
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(2500)
    pg.locator("input[name=search]").fill(f"{tag} viejo")
    expect(rows).to_have_count(1, timeout=10000)
    lst2 = call("POST", f"{base}/modules/", {"name": f"E2E Grupo / Otra {tag[-6:]}"})["data"]
    call("POST", f"{base}/issues/{old['id']}/modules/", {"modules": [lst2["id"]], "removed_modules": []})
    pg.locator("[data-mawesi=table-select-all]").check()
    bar.locator("[data-mawesi=table-bulk-list]").select_option(lst["id"])
    expect(bar).to_have_count(0, timeout=15000)
    got = call("GET", f"{base}/issues/{old['id']}/")["data"]
    checks["grupo_lee_lo_actual"] = got["module_ids"] == [lst["id"]]

    # 7. Más de 20 tareas: pregunta antes; cancelar no cambia nada
    many = [call("POST", f"{base}/issues/", {"name": f"Muchas {tag} {i}"})["data"] for i in range(21)]
    pg.reload(wait_until="networkidle"); pg.wait_for_timeout(2500)
    pg.locator("input[name=search]").fill(f"Muchas {tag}")
    expect(rows).to_have_count(21, timeout=10000)
    confirm = pg.locator("[data-mawesi=confirm]")

    def bulk_priority():
        bar.locator("[data-mawesi=table-bulk-priority] button").click()
        choose("Urgent")
        expect(confirm).to_be_visible(timeout=5000)

    count = lambda: sum(call("GET", f"{base}/issues/{m['id']}/")["data"]["priority"] == "urgent" for m in many)
    pg.locator("[data-mawesi=table-select-all]").check()
    bulk_priority()
    checks["muchas_pregunta"] = "21" in confirm.inner_text()
    pg.screenshot(path=f"{OUT}/table-bulk-confirm.png")
    confirm.locator("button").first.click()
    expect(confirm).to_have_count(0, timeout=5000)
    checks["muchas_cancelar"] = count() == 0 and "21" in bar.inner_text()
    bulk_priority()
    pg.locator("[data-mawesi=confirm-ok]").click()
    expect(bar).to_have_count(0, timeout=30000)
    checks["muchas_confirmar"] = count() == 21
    # Se borran: con tantas tareas en Backlog, los E2E que siguen no encuentran las suyas en la primera página
    for m in many + [old]:
        call("DELETE", f"{base}/issues/{m['id']}/")
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
