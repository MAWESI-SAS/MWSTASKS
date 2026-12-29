"""E2E de no perder ni confundir datos: avisos cuando algo no carga, horas de una tarea borrada, detalle por lista,
cronómetro olvidado, decimales, dos marcas seguidas, quitar una opción en uso, reglas sin valor y columnas plegadas.

Uso: RUN=<id> CHROME=<ruta-opcional> python3 web/e2e/datos.py <carpeta-capturas>
Necesita el workspace de smoke.py con el mismo RUN (mawesi-qa-<RUN>, proyecto CQA). Usa un proyecto propio (DAT) y lo
borra al final.
"""
import datetime, os, re, sys, time
from playwright.sync_api import expect, sync_playwright

BASE, OUT, RUN = "http://localhost:8088", sys.argv[1], os.environ.get("RUN", "1")
WS = f"mawesi-qa-{RUN}"
API = """async ([method, path, body]) => {
  const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1]
    || (await (await fetch('/auth/get-csrf-token/', {credentials: 'include'})).json()).csrf_token;
  const r = await fetch(path, {method, credentials: 'include',
    headers: {'Content-Type': 'application/json', 'X-CSRFToken': csrf}, body: body ? JSON.stringify(body) : undefined});
  return {status: r.status, data: await r.json().catch(() => null)};
}"""
LENTO = 60000  # en una máquina lenta la página se dibuja bastante después de "networkidle"
checks = {}
hoy = datetime.date.today()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    pg = b.new_page(viewport={"width": 1440, "height": 900}, locale="en-US")  # en inglés type=number no acepta la coma
    pg.set_default_timeout(LENTO)
    pg.goto(BASE + "/"); pg.fill("input[name=email]", "qa@mawesi.local"); pg.keyboard.press("Enter")
    pg.wait_for_selector("input[name=password]"); pg.fill("input[name=password]", "Mawesi-Prueba-2026!"); pg.keyboard.press("Enter")
    pg.wait_for_timeout(4000)

    def call(method, path, body=None):
        r = pg.evaluate(API, [method, path, body])
        assert r["status"] < 400, (method, path, r)
        return r["data"]

    def until(get, want):
        """Repite la lectura hasta que da lo esperado (o pasan 30 s)."""
        for _ in range(60):
            if get() == want:
                return True
            pg.wait_for_timeout(500)
        return False

    for old in call("GET", f"/api/workspaces/{WS}/projects/"):
        if old["identifier"] == "DAT":
            call("DELETE", f"/api/workspaces/{WS}/projects/{old['id']}/")
    pid = call("POST", f"/api/workspaces/{WS}/projects/", {"name": f"Datos E2E {int(time.time())}", "identifier": "DAT", "module_view": True})["id"]
    base, ext = f"/api/workspaces/{WS}/projects/{pid}", f"/api/mawesi/workspaces/{WS}/projects/{pid}"
    states = call("GET", f"{base}/states/")
    state = lambda group: next(s for s in states if s["group"] == group)
    issue = lambda name: call("POST", f"{base}/issues/", {"name": name, "state_id": state("backlog")["id"]})
    viva, borrada = issue("Tarea viva"), issue("Tarea que se borra")
    lista = call("POST", f"{base}/modules/", {"name": "Soporte E2E"})
    call("POST", f"{base}/issues/{viva['id']}/modules/", {"modules": [lista["id"]], "removed_modules": []})
    for i, minutes in ((viva, 90), (borrada, 45)):
        call("POST", f"{ext}/issues/{i['id']}/worklogs/", {"duration_minutes": minutes, "date": hoy.isoformat()})
    call("DELETE", f"{base}/issues/{borrada['id']}/")
    field = lambda name, type_, options=(): call("POST", f"{ext}/properties/", {"name": name, "type": type_, "options": [{"name": o} for o in options]})
    numero, varias = field("Costo", "number"), field("Áreas", "multi_select", ["Uno", "Dos", "Tres"])

    def failing(pattern, url, where, retry_shows):
        """Con el pedido caído se ve el aviso; «Reintentar» trae lo que había."""
        pg.route(pattern, lambda r: r.fulfill(status=500, body="{}") if r.request.method == "GET" else r.continue_())
        pg.goto(url, wait_until="domcontentloaded")
        warning = pg.locator(f"{where} [data-mawesi=load-error]").first
        expect(warning).to_be_visible(timeout=LENTO)
        pg.unroute(pattern)
        warning.locator("[data-mawesi=load-retry]").click()
        expect(pg.locator(retry_shows).first).to_be_visible(timeout=LENTO)
        return True

    # 1. Lo que no se pudo cargar no se ve como "no hay nada"
    task = f"{BASE}/{WS}/browse/DAT-{viva['sequence_id']}/"
    checks["aviso_reporte"] = failing("**/worklogs/report/**", f"{BASE}/{WS}/mawesi/horas/", "[data-mawesi=report]", "[data-mawesi=report-table]")
    checks["aviso_por_mes"] = failing("**/worklogs/summary/**", f"{BASE}/{WS}/mawesi/horas/?vista=mes", "[data-mawesi=report-monthly]", "[data-mawesi=summary-table]")
    checks["aviso_tabla"] = failing("**/table/**", f"{BASE}/{WS}/projects/{pid}/mawesi-tabla/", "[data-mawesi=table]", "[data-mawesi=table-row]")
    checks["aviso_reglas"] = failing("**/automations/**", f"{BASE}/{WS}/settings/projects/{pid}/mawesi-reglas/", "[data-mawesi=automations-settings]", "[data-mawesi=auto-new]")
    checks["aviso_horas"] = failing("**/worklogs/", task, "[data-mawesi=worklog-panel]", "[data-mawesi=worklog-entry]")

    # 2. Horas de una tarea borrada: siguen en el reporte, sin link
    pg.goto(f"{BASE}/{WS}/mawesi/horas/", wait_until="networkidle")
    pg.locator("select[name=project]").select_option(pid)
    gone = pg.locator("[data-mawesi=report-table] tr", has_text="Tarea que se borra")
    expect(gone).to_have_count(1, timeout=LENTO)
    checks["horas_de_la_borrada"] = gone.locator("[data-mawesi=report-deleted]").count() == 1 and gone.locator("a").count() == 0
    expect(pg.locator("[data-mawesi=report-total]")).to_have_text("2 h 15 min", timeout=LENTO)  # antes llega el de todos
    checks["total_con_la_borrada"] = True
    pg.screenshot(path=f"{OUT}/datos-reporte.png")

    # 3. Por mes → por lista: la celda abre solo las horas de esa lista
    pg.locator("[data-mawesi=report-tab-monthly]").click()
    pg.locator("select[name=summary_project]").select_option(pid)
    pg.locator("select[name=group_by]").select_option("module")
    pg.locator("[data-mawesi=summary-row]", has_text="Soporte E2E").locator(f"[data-mawesi=summary-cell-{hoy:%Y-%m}]").click()
    expect(pg.locator("[data-mawesi=report-list]")).to_contain_text("Soporte E2E", timeout=LENTO)
    expect(pg.locator("[data-mawesi=report-total]")).to_have_text("1 h 30 min", timeout=LENTO)
    pg.locator("[data-mawesi=report-list]").click()
    expect(pg.locator("[data-mawesi=report-total]")).to_have_text("2 h 15 min", timeout=LENTO)
    checks["detalle_por_lista"] = True

    # 4. Campos: la coma decimal se guarda, un texto no, y dos marcas seguidas quedan las dos
    pg.goto(task, wait_until="networkidle"); pg.wait_for_timeout(1500)
    panel = pg.locator("[data-mawesi=sidebar-panel] [data-mawesi=properties-panel]")
    f = lambda n: panel.locator(f'[data-mawesi-field="{n}"]')
    values = lambda: call("GET", f"{ext}/issues/{viva['id']}/property-values/")
    panel.locator("[data-mawesi=fields-toggle]").click()  # los vacíos vienen plegados
    money = f("Costo").locator("input")
    money.click(); pg.keyboard.type("1,5"); pg.keyboard.press("Enter")
    expect(money).to_have_value("1.5", timeout=LENTO)
    checks["coma_decimal"] = until(lambda: values().get(numero["id"]), 1.5)
    money.fill("-"); money.press("Enter"); pg.wait_for_timeout(800)
    checks["texto_no_borra_el_numero"] = money.input_value() == "1.5" and values().get(numero["id"]) == 1.5
    f("Áreas").locator("button").click()
    for name in ("Uno", "Tres"):  # seguidas, sin esperar al servidor
        f("Áreas").locator("label", has_text=name).click()
    chosen = {o["id"] for o in varias["options"] if o["name"] in ("Uno", "Tres")}
    checks["dos_marcas_seguidas"] = until(lambda: set(values().get(varias["id"]) or []), chosen)
    panel.locator("h5").click()

    # 5. Estimado: se ve cómo se entendió lo escrito ("8" son minutos)
    est = pg.locator("[data-mawesi=sidebar-panel] [data-mawesi=estimate-panel]")
    est.locator("[data-mawesi=estimate-edit]").click()
    est.locator("input[name=estimate-original]").fill("8")
    checks["estimado_muestra_minutos"] = est.locator("[data-mawesi=estimate-preview]").inner_text().strip() == "= 8 min"
    est.locator("input[name=estimate-original]").fill("1,5h")
    checks["estimado_acepta_1_5h"] = est.locator("[data-mawesi=estimate-preview]").inner_text().strip() == "= 1 h 30 min"
    est.locator("input[name=estimate-original]").fill("")

    # 6. Cronómetro olvidado: parar pide revisar el tiempo y guarda el corregido
    start = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=65)).isoformat()
    running = call("POST", f"{ext}/issues/{viva['id']}/timer/start/", {})["timer"]
    pg.route("**/timer/", lambda r: r.fulfill(json={"timer": {**running, "started_at": start}}) if r.request.method == "GET" and state_of["on"] else r.continue_())
    state_of = {"on": True}
    pg.goto(task, wait_until="networkidle")
    float_ = pg.locator("[data-mawesi=running-timer]")
    expect(float_).to_be_visible(timeout=LENTO)
    float_.locator("button").first.click()
    modal = pg.locator("[data-mawesi=worklog-modal]")
    expect(modal.locator("[data-mawesi=worklog-notice]")).to_contain_text("65 h", timeout=LENTO)
    checks["olvidado_pide_revisar"] = modal.locator("input[name=duration]").input_value() == ""
    pg.screenshot(path=f"{OUT}/datos-cronometro.png")
    modal.locator("input[name=duration]").fill("2h")
    state_of["on"] = False
    modal.locator("button[type=submit]").click()
    expect(float_).to_have_count(0, timeout=LENTO)
    logged = sorted(w["duration_minutes"] for w in call("GET", f"{ext}/issues/{viva['id']}/worklogs/"))
    checks["guarda_lo_corregido"] = logged == [90, 120] and call("GET", f"/api/mawesi/workspaces/{WS}/timer/")["timer"] is None
    pg.unroute("**/timer/")

    # 7. Campos en Configuración: el motivo del servidor se ve y quitar una opción en uso se confirma
    pg.goto(f"{BASE}/{WS}/settings/projects/{pid}/mawesi-campos/", wait_until="networkidle"); pg.wait_for_timeout(1000)
    form = pg.locator("[data-mawesi=property-modal]")
    pg.locator("[data-mawesi=property-add]").click()
    form.locator("input[name=name]").fill("Costo"); form.locator("button[type=submit]").click()
    expect(form.locator("[role=alert]")).to_contain_text(re.compile("existe", re.I), timeout=LENTO)
    checks["motivo_del_servidor"] = True
    pg.keyboard.press("Escape")
    row = pg.locator("[data-mawesi=property-row]", has_text="Áreas")
    options = lambda: [o["name"] for x in call("GET", f"{ext}/properties/") if x["name"] == "Áreas" for o in x["options"]]
    row.hover(); row.locator("[data-mawesi=property-edit]").click()
    form.locator("[data-mawesi=remove-option]").first.click()
    form.locator("button[type=submit]").click()
    confirm = pg.locator("[data-mawesi=confirm]")
    expect(confirm).to_contain_text("Uno", timeout=LENTO)
    pg.screenshot(path=f"{OUT}/datos-quitar-opcion.png")
    confirm.locator("button").first.click()
    expect(confirm).to_have_count(0, timeout=LENTO)
    checks["cancelar_no_quita"] = form.is_visible() and options() == ["Uno", "Dos", "Tres"]
    form.locator("button[type=submit]").click(); confirm.locator("[data-mawesi=confirm-ok]").click()
    expect(form).to_have_count(0, timeout=LENTO)
    checks["confirmar_quita"] = until(options, ["Dos", "Tres"])

    # 8. Reglas: una acción marcada sin valor no se guarda
    pg.goto(f"{BASE}/{WS}/settings/projects/{pid}/mawesi-reglas/", wait_until="networkidle")
    pg.locator("[data-mawesi=auto-new]").click()
    rule = pg.locator("[data-mawesi=auto-form]")
    rule.locator("input[name=name]").fill("Sin valor"); rule.locator("input[name=on-state_id]").check()
    rule.locator("[data-mawesi=auto-save]").click()
    expect(rule.locator("[role=alert]")).to_be_visible(timeout=LENTO)
    checks["regla_sin_valor"] = call("GET", f"{ext}/automations/")["rules"] == []

    # 9. Tablero: una columna vacía abierta a mano no se cierra al recibir la primera tarjeta
    started = state("started")
    call("PATCH", f"{base}/user-properties/", {"display_filters": {"layout": "kanban", "group_by": "state", "order_by": "sort_order", "show_empty_groups": True}})
    pg.goto(f"{BASE}/{WS}/projects/{pid}/issues/", wait_until="networkidle"); pg.wait_for_timeout(2500)
    # Plegada, la columna es un solo botón vertical con su nombre; abierta, tiene la cabecera con el botón de plegar.
    folded = pg.locator(f"button[aria-label='{started['name']}'][aria-expanded=false]")
    expect(folded).to_have_count(1, timeout=LENTO)
    folded.click()
    expect(folded).to_have_count(0, timeout=LENTO)
    call("PATCH", f"{base}/issues/{viva['id']}/", {"state_id": started["id"]})
    pg.reload(wait_until="networkidle")
    expect(pg.locator(f"#issue-{viva['id']}")).to_be_visible(timeout=LENTO)
    checks["columna_abierta_sigue_abierta"] = folded.count() == 0
    pg.screenshot(path=f"{OUT}/datos-tablero.png")

    # 10. Capacidad: borrar las horas por día no guarda 0
    me = call("GET", "/api/users/me/")["id"]
    call("PATCH", f"{base}/issues/{viva['id']}/", {"assignee_ids": [me], "start_date": hoy.isoformat(), "target_date": hoy.isoformat()})
    pg.goto(f"{BASE}/{WS}/mawesi/carga/?proyecto={pid}", wait_until="networkidle"); pg.wait_for_timeout(1500)
    hours = pg.locator("input[name^=capacity-]").first
    before = hours.input_value()
    hours.fill(""); hours.press("Enter"); pg.wait_for_timeout(1000)
    checks["vacio_no_guarda_cero"] = hours.input_value() == before != "0"
    hours.fill("7,5"); hours.press("Enter")
    checks["horas_con_coma"] = until(hours.input_value, "7.5")
    hours.fill(before); hours.press("Enter"); pg.wait_for_timeout(1000)

    call("DELETE", f"{base}/")
    b.close()
print(checks)
sys.exit(0 if all(checks.values()) else 1)
