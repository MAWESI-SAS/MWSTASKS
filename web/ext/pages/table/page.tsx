/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Vista "Tabla" de un proyecto (como la de ClickUp): una fila por tarea, con estado, responsables, vencimiento,
 * horas y cada campo propio como columna. Filtra por lista, busca, ordena y exporta CSV.
 * Admins y miembros editan en la celda (como en ClickUp): estado, prioridad, responsables, vencimiento y campos.
 * El cambio se ve al instante y se guarda por la API de Plane (o la de campos); si falla, vuelve atrás.
 * Con las casillas de la izquierda se marcan varias tareas y se les cambia juntas estado, prioridad, responsable o lista
 * (`table/bulk.ts`).
 * Con cientos de tareas solo se dibujan las filas que se ven (`table/window.ts`); buscar, ordenar, marcar y exportar
 * trabajan sobre todas. Lista, búsqueda y orden van en la URL, así siguen ahí al abrir una tarea y volver.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "react-router";
import useSWR from "swr";
import { ArrowDown, ArrowUp, Download } from "../../ui/icons";
import { withoutDependencyToast } from "../../dependencies/blocked-toast";
import { groupModules } from "../../folders/group";
import { useT } from "../../i18n";
import { apiError } from "../../lib/api-error";
import { createSaveQueue } from "../../lib/save-queue";
import { useUrlFilters, useUrlText } from "../../lib/use-url-filters";
import {
  Button, EUserPermissions, Input, MemberSelect, PageHead, PrioritySelect, StateSelect, TOAST_TYPE,
  setToast, useMember, useModule, useProject, useUserPermissions, useUserProfile,
} from "../../plane";
import type { TIssuePriorities } from "../../plane";
import type { TProperty, TValue } from "../../properties/service";
import { propertyService } from "../../properties/service";
import { CONFIRM_ABOVE, runLimited } from "../../table/bulk";
import { TableRow } from "../../table/row";
import type { TIssuePatch, TRowShared } from "../../table/row";
import { cellText, filterRows, formatSort, parseSort, sortRows } from "../../table/rows";
import type { SortKey, TOption } from "../../table/rows";
import { currentLinks, issueService, moduleService, tableService } from "../../table/service";
import type { TPropValue, TTable, TTableProperty, TTableRow } from "../../table/service";
import { PROPERTY_WIDTH, ROW_HEIGHT, slotsOf, visibleProperties, visibleRows } from "../../table/window";
import type { TRange } from "../../table/window";
import { useProjectTypes } from "../../types/use-types";
import { MawesiConfirm } from "../../ui/confirm";
import { LoadError } from "../../ui/load-error";
import { cell, downloadCSV } from "../../worklog/csv";

const selectClass = "block h-9 rounded-md border border-subtle bg-surface-1 px-2 text-13 text-primary";

/** Guarda una tarea de un cambio en grupo. Puede devolver cómo quedó en el servidor. */
type TBulkSave = (r: TTableRow) => Promise<Partial<TTableRow> | void>;
/** Pedidos a la vez en un cambio en grupo. */
const BULK_LIMIT = 5;
const bulkButton = "flex h-8 items-center rounded-md border border-subtle px-3 text-13 text-primary hover:bg-layer-1";
/** Ancho de cada columna, en píxeles. Fijos: con filas que entran y salen, el ancho no puede salir del contenido. */
const WIDTH = { check: 40, id: 96, name: 288, state: 200, priority: 136, assignees: 128, due: 152, hours: 104 };
/** Las que quedan fijas a la izquierda tapan ese ancho. */
const stickyWidth = (canEdit: boolean) => (canEdit ? WIDTH.check : 0) + WIDTH.id + WIDTH.name;
const leadWidth = (canEdit: boolean) => stickyWidth(canEdit) + WIDTH.state + WIDTH.priority + WIDTH.assignees + WIDTH.due + WIDTH.hours;
const NO_PROPERTIES: TTableProperty[] = [];
const NO_ROWS: TTableRow[] = [];
const NO_STATES: TTable["states"] = {};

const keepIfEqual = (next: TRange) => (now: TRange) => (now.first === next.first && now.last === next.last ? now : next);

/** Caja con desplazamiento: qué filas y qué columnas de campos se ven. Solo avisa cuando cambian. */
const useVisibleCells = (canEdit: boolean) => {
  const box = useRef<HTMLDivElement>(null);
  const [rowRange, setRowRange] = useState<TRange>({ first: 0, last: 0 });
  const [propertyRange, setPropertyRange] = useState<TRange>({ first: 0, last: 0 });
  const measure = useCallback(() => {
    if (!box.current) return;
    const { scrollTop, scrollLeft, clientHeight, clientWidth } = box.current;
    const sticky = stickyWidth(canEdit);
    setRowRange(keepIfEqual(visibleRows(scrollTop, clientHeight)));
    setPropertyRange(keepIfEqual(visibleProperties(scrollLeft + sticky - leadWidth(canEdit), clientWidth - sticky)));
  }, [canEdit]);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [measure]);
  return { box, rowRange, propertyRange, measure };
};

const ProjectTablePage = observer(function ProjectTablePage() {
  const t = useT();
  const { workspaceSlug = "", projectId = "" } = useParams();
  const url = useUrlFilters();
  const [params, setFilters] = url;
  const moduleId = params.get("module") ?? "";
  const closed = params.get("closed") === "1";
  const { text: query, setText: setQuery, saved: savedQuery, save: saveQuery } = useUrlText("q", url);
  const rawSort = params.get("sort");
  const sort = useMemo(() => parseSort(rawSort), [rawSort]);
  const { getPartialProjectById } = useProject();
  const moduleStore = useModule();
  const {
    getUserDetails,
    project: { getProjectMemberIds },
  } = useMember();
  const { data: profile } = useUserProfile();
  const identifier = getPartialProjectById(projectId)?.identifier ?? "";
  const { getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const role = getProjectRoleByWorkspaceSlugAndProjectId(workspaceSlug, projectId);
  const canEdit = role === EUserPermissions.ADMIN || role === EUserPermissions.MEMBER;
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [queue] = useState(createSaveQueue);
  // Dónde está el foco: esa fila y esa columna se dibujan siempre.
  const [focusedRow, setFocusedRow] = useState("");
  const [focusedProperty, setFocusedProperty] = useState(-1);
  const { box, rowRange, propertyRange, measure } = useVisibleCells(canEdit);
  const [toConfirm, setToConfirm] = useState<{ total: number; run: () => Promise<void> } | null>(null);
  // Otra lista u otro proyecto: la marca anterior ya no aplica.
  useEffect(() => setSelected(new Set()), [workspaceSlug, projectId, moduleId, closed]);

  const filters = { ...(moduleId ? { module: moduleId } : {}), ...(closed ? { closed: "1" as const } : {}) };
  const { data: base, error, isLoading, mutate } = useSWR(
    workspaceSlug && projectId ? ["mawesi-table", workspaceSlug, projectId, moduleId, closed] : null,
    () => tableService.table(workspaceSlug, projectId, filters),
    { revalidateOnFocus: false }
  );
  // No entraron todas las tareas: la búsqueda la hace el servidor, sobre todas (con una sola letra no vale la pena).
  const search = query.trim().toLowerCase();
  const saved = savedQuery.trim().toLowerCase();
  const remoteQuery = base?.truncated && saved.length > 1 ? saved : "";
  const {
    data: answer,
    error: searchError,
    mutate: mutateFound,
  } = useSWR(
    remoteQuery ? ["mawesi-table-search", workspaceSlug, projectId, moduleId, closed, remoteQuery] : null,
    async () => ({ ...(await tableService.table(workspaceSlug, projectId, { ...filters, search: remoteQuery })), query: remoteQuery }),
    { revalidateOnFocus: false, keepPreviousData: true }
  );
  // Mientras se sigue escribiendo vale la respuesta anterior si la búsqueda nueva la contiene: lo que se busca está ahí.
  const found = remoteQuery && answer && search.includes(answer.query) ? answer : undefined;
  const searching = !!base?.truncated && search.length > 1 && !searchError && answer?.query !== search;
  const data = found ?? base;
  /** Cambia las filas en pantalla, en la lista y en el resultado de la búsqueda. */
  const mutateRows = useCallback(
    (change: (r: TTableRow) => TTableRow) => {
      const apply = <T extends TTable>(d: T | undefined) => d && { ...d, rows: d.rows.map(change) };
      return Promise.all([mutate(apply, { revalidate: false }), mutateFound(apply, { revalidate: false })]);
    },
    [mutate, mutateFound]
  );
  const tree = groupModules(moduleStore.getProjectModuleDetails(projectId) ?? []);

  const { types } = useProjectTypes(workspaceSlug, projectId);
  // Lista filtrada con tipo: solo las columnas de los campos de ese tipo (como el panel de la tarea).
  const listType = moduleId ? types.find((ty) => ty.module_ids.includes(moduleId)) : undefined;
  const allProps = data?.properties ?? NO_PROPERTIES;
  const props = useMemo(
    () => (listType ? listType.property_ids.map((id) => allProps.find((p) => p.id === id)).filter((p): p is TTableProperty => !!p) : allProps),
    [allProps, listType]
  );
  const columns = useMemo<TProperty[]>(() => props.map((p) => ({ ...p, description: "" })), [props]);
  const states = data?.states ?? NO_STATES;
  const options = useMemo(() => new Map<string, TOption>(props.flatMap((p) => p.options.map((o) => [o.id, o] as const))), [props]);
  const userName = useCallback((id: string) => getUserDetails(id)?.display_name ?? "", [getUserDetails]);

  /**
   * Cambia un dato de la fila en pantalla al instante y lo guarda; si el servidor lo rechaza, vuelve atrás solo ese dato
   * (`put` lo pone en la fila que se ve en ese momento). Así no se pierde otro cambio hecho mientras tanto.
   */
  const edit = useCallback(
    async <V,>(row: TTableRow, name: string, before: V, value: V, put: (r: TTableRow, v: V) => TTableRow, save: () => Promise<V>) => {
      const show = (v: V) => mutateRows((x) => (x.id === row.id ? put(x, v) : x));
      void show(value);
      const r = await queue(`${row.id}:${name}`, before, save);
      if (r.latest) await show(r.ok ? r.value : (r.saved as V));
      if (!r.ok) setToast({ type: TOAST_TYPE.ERROR, title: t("table.save_error"), message: apiError(r.error, "") || undefined });
    },
    [mutateRows, queue, t]
  );
  const patchIssue = useCallback(
    <K extends keyof TIssuePatch>(row: TTableRow, key: K, value: TTableRow[K]) =>
      void edit(row, key, row[key], value, (r, v) => ({ ...r, [key]: v }), async () => {
        await issueService.patchIssue(workspaceSlug, projectId, row.id, { [key]: value });
        return value;
      }),
    [edit, workspaceSlug, projectId]
  );
  const patchValue = useCallback(
    (row: TTableRow, propId: string, value: TValue) =>
      void edit(
        row,
        propId,
        row.values[propId] ?? null,
        value as TPropValue,
        (r, v) => ({ ...r, values: { ...r.values, [propId]: v } }),
        async () => ((await propertyService.setValues(workspaceSlug, projectId, row.id, { [propId]: value }))[propId] ?? null) as TPropValue
      ),
    [edit, workspaceSlug, projectId]
  );
  const toggle = useCallback(
    (id: string) =>
      setSelected((s) => {
        const next = new Set(s);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    []
  );

  const members = getProjectMemberIds(projectId, false)?.length; // los nombres llegan después que las tareas
  const sorted = useMemo(
    () => sortRows(data?.rows ?? NO_ROWS, sort, { properties: props, states, options, userName }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.rows, sort, props, states, options, userName, members]
  );
  const shownQuery = useDeferredValue(query); // primero se ve la tecla y después las filas
  const rows = useMemo(() => filterRows(sorted, shownQuery, identifier), [sorted, shownQuery, identifier]);
  // Otra búsqueda u otro orden: se empieza a ver desde arriba. Con llaves: en Chrome nuevo `scrollTo` devuelve una promesa
  // y React tomaría lo que devuelve el efecto como función de limpieza (se cae la página).
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [box, shownQuery, sort]);
  const slots = slotsOf(rowRange, rows.length, focusedRow ? rows.findIndex((r) => r.id === focusedRow) : -1);
  const propertySlots = useMemo(() => slotsOf(propertyRange, columns.length, focusedProperty), [propertyRange, columns.length, focusedProperty]);
  const shared = useMemo<TRowShared>(
    () => ({
      workspaceSlug, projectId, identifier, columns, states, options,
      weekStartsOn: profile?.start_of_the_week,
      onPatch: patchIssue, onValue: patchValue, onToggle: toggle, onFocusRow: setFocusedRow, onFocusProperty: setFocusedProperty,
    }),
    [workspaceSlug, projectId, identifier, columns, states, options, profile?.start_of_the_week, patchIssue, patchValue, toggle]
  );

  // Solo cuentan las marcadas que se ven (la búsqueda puede esconder alguna).
  const picked = rows.filter((r) => selected.has(r.id));
  const allPicked = rows.length > 0 && picked.length === rows.length;
  const toggleAll = () => setSelected(allPicked ? new Set() : new Set(rows.map((r) => r.id)));

  /**
   * Cambio en grupo: las marcadas que cambian (`targets`) se ven al instante con `next`; `save` guarda cada una.
   * Lo que devuelve `save` (si devuelve algo) es lo que quedó en el servidor y reemplaza a `next`.
   * Las que el servidor rechaza vuelven a como estaban y quedan marcadas.
   */
  const bulkApply = async (targets: TTableRow[], next: (r: TTableRow) => Partial<TTableRow>, save: TBulkSave) => {
    const setRows = (list: TTableRow[], patch: (r: TTableRow) => Partial<TTableRow>) => {
      const m = new Map(list.map((r) => [r.id, patch(r)]));
      return mutateRows((x) => (m.has(x.id) ? { ...x, ...m.get(x.id) } : x));
    };
    await setRows(targets, next);
    setBulk({ done: 0, total: targets.length });
    const stored = new Map<string, Partial<TTableRow>>();
    const failed = await withoutDependencyToast(() =>
      runLimited(
        targets,
        BULK_LIMIT,
        async (r) => {
          const row = await save(r);
          if (row) stored.set(r.id, row);
        },
        (done) => setBulk({ done, total: targets.length })
      )
    );
    setBulk(null);
    if (stored.size) await setRows(targets.filter((r) => stored.has(r.id)), (r) => stored.get(r.id) ?? {});
    const ok = targets.length - failed.length;
    if (failed.length) {
      await setRows(failed, (r) => r);
      setSelected(new Set(failed.map((r) => r.id)));
      setToast({
        type: TOAST_TYPE.WARNING,
        title: t("table.bulk_partial").replace("{ok}", String(ok)).replace("{fail}", String(failed.length)),
      });
    } else {
      setSelected(new Set());
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("table.bulk_done").replace("{n}", String(ok)) });
    }
  };
  /** Con muchas tareas pide confirmación antes de tocar nada. */
  const bulkRun = async (targets: TTableRow[], next: (r: TTableRow) => Partial<TTableRow>, save: TBulkSave) => {
    if (!targets.length) return setSelected(new Set());
    const run = () => bulkApply(targets, next, save);
    if (targets.length > CONFIRM_ABOVE) return setToConfirm({ total: targets.length, run });
    return run();
  };
  const bulkPatch = (targets: TTableRow[], patch: TIssuePatch) =>
    bulkRun(targets, () => patch, async (r) => void (await issueService.patchIssue(workspaceSlug, projectId, r.id, patch)));
  const bulkState = (state_id: string) => bulkPatch(picked.filter((r) => r.state_id !== state_id), { state_id });
  const bulkPriority = (priority: TIssuePriorities) => bulkPatch(picked.filter((r) => r.priority !== priority), { priority });
  /** Suma la persona a los responsables de cada tarea (no saca a los que ya estaban). */
  const bulkAssignee = (userId: string | null) =>
    userId &&
    bulkRun(
      picked.filter((r) => !r.assignee_ids.includes(userId)),
      (r) => ({ assignee_ids: [...r.assignee_ids, userId] }),
      async (r) => {
        const now = (await currentLinks(workspaceSlug, projectId, r.id)).assignee_ids;
        const assignee_ids = now.includes(userId) ? now : [...now, userId];
        if (assignee_ids !== now) await issueService.patchIssue(workspaceSlug, projectId, r.id, { assignee_ids });
        return { assignee_ids };
      }
    );
  /** Mueve a una lista: queda solo en esa (como mover en el árbol de ClickUp). */
  const bulkList = (listId: string) =>
    bulkRun(
      picked.filter((r) => r.module_ids.length !== 1 || r.module_ids[0] !== listId),
      () => ({ module_ids: [listId] }),
      async (r) => {
        const now = (await currentLinks(workspaceSlug, projectId, r.id)).module_ids;
        await moduleService.addModulesToIssue(workspaceSlug, projectId, r.id, {
          modules: now.includes(listId) ? [] : [listId],
          removed_modules: now.filter((m) => m !== listId),
        });
      }
    );
  // Con casillas, ID y Tarea se corren a la derecha (siguen fijas a la izquierda).
  const idLeft = canEdit ? "left-10" : "left-0";
  const taskLeft = canEdit ? "left-[8.5rem]" : "left-24";
  const headClass = "sticky top-0 bg-surface-1 px-3 py-2 text-left text-11 font-medium text-secondary";
  const widths = [
    ...(canEdit ? [WIDTH.check] : []),
    WIDTH.id, WIDTH.name, WIDTH.state, WIDTH.priority, WIDTH.assignees, WIDTH.due, WIDTH.hours,
    ...columns.map(() => PROPERTY_WIDTH),
  ];
  const head = (key: SortKey, label: string, className = "z-10") => (
    <th key={key} className={`${headClass} ${className}`} aria-sort={sort.key !== key ? "none" : sort.desc ? "descending" : "ascending"}>
      <button
        type="button"
        className="flex max-w-full items-center gap-1 hover:text-primary"
        title={label}
        onClick={() => setFilters({ sort: formatSort({ key, desc: sort.key === key ? !sort.desc : false }), q: query })}
      >
        <span className="truncate">{label}</span>
        {sort.key === key && (sort.desc ? <ArrowDown className="size-3 shrink-0" /> : <ArrowUp className="size-3 shrink-0" />)}
      </button>
    </th>
  );

  const exportCSV = () => {
    const header = ["ID", t("table.task"), t("table.state"), t("table.priority"), t("table.assignees"), t("table.due"), t("table.hours"), ...props.map((p) => p.name)];
    const lines = rows.map((r) =>
      [
        `${identifier}-${r.sequence_id}`,
        r.name,
        r.state_id ? (states[r.state_id]?.name ?? "") : "",
        r.priority,
        r.assignee_ids.map(userName).join(", "),
        r.target_date ?? "",
        (r.minutes / 60).toFixed(2).replace(".", ","),
        ...props.map((p) => cellText(p, r.values[p.id], options, userName)),
      ]
        .map(cell)
        .join(";")
    );
    downloadCSV("﻿" + [header.map(cell).join(";"), ...lines].join("\r\n"), `tabla_${identifier}.csv`);
  };

  return (
    <>
      <PageHead title={t("table.title")} />
      <div className="flex h-full w-full flex-col gap-3 overflow-hidden p-4" data-mawesi="table">
        <div className="flex flex-wrap items-end gap-3 [&_input]:h-9">
          <label className="space-y-1">
            <span className="block text-13 text-secondary">{t("table.list")}</span>
            <select name="module" className={selectClass} value={moduleId} onChange={(e) => setFilters({ module: e.target.value, q: query })}>
              <option value="">{t("table.all_lists")}</option>
              {tree.folders.map((f) => (
                <optgroup key={f.name} label={f.name}>
                  {f.lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              {tree.loose.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-56 flex-1 space-y-1">
            <span className="block text-13 text-secondary">&nbsp;</span>
            <Input
              name="search"
              value={query}
              placeholder={t("table.search")}
              aria-label={t("table.search")}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={saveQuery}
              className="w-full"
            />
          </label>
          <label className="flex h-9 items-center gap-2 text-13">
            <input type="checkbox" name="closed" checked={closed} onChange={(e) => setFilters({ closed: e.target.checked ? "1" : "", q: query })} />
            {t("table.closed")}
          </label>
          <span className="flex h-9 items-center text-13 text-secondary" data-mawesi="table-count">
            {searching ? t("table.loading") : `${rows.length} ${t("table.count")}`}
          </span>
          <Button type="button" variant="secondary" size="lg" prependIcon={<Download />} onClick={exportCSV} disabled={!rows.length} data-mawesi="table-export">
            {t("table.export")}
          </Button>
        </div>
        {data?.truncated && <p className="text-13 text-warning-primary">{t("table.truncated")}</p>}
        {searchError && <LoadError onRetry={() => mutateFound()} />}
        <div ref={box} onScroll={measure} className="min-h-0 flex-1 overflow-auto rounded-lg border border-subtle">
          {error && !base ? (
            <div className="p-4">
              <LoadError onRetry={() => mutate()} />
            </div>
          ) : isLoading ? (
            <p className="p-4 text-13 text-tertiary">{t("table.loading")}</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-13 text-tertiary">{t("table.empty")}</p>
          ) : (
            <table
              className="table-fixed border-collapse text-13"
              style={{ width: `max(100%, ${widths.reduce((a, b) => a + b, 0)}px)` }}
              aria-rowcount={rows.length + 1}
            >
              <colgroup>
                {widths.map((width, i) => (
                  <col key={i} style={{ width }} />
                ))}
                {/* Se queda con el ancho que sobra: las columnas fijas necesitan medir lo que dicen. */}
                <col />
              </colgroup>
              <thead>
                <tr className="border-b border-subtle">
                  {canEdit && (
                    <th className={`${headClass} left-0 z-20`}>
                      <input
                        type="checkbox"
                        name="select-all"
                        aria-label={t("table.select_all")}
                        checked={allPicked}
                        ref={(el) => {
                          if (el) el.indeterminate = picked.length > 0 && !allPicked;
                        }}
                        onChange={toggleAll}
                        disabled={bulk !== null}
                        data-mawesi="table-select-all"
                      />
                    </th>
                  )}
                  {head("id", "ID", `${idLeft} z-20`)}
                  {head("name", t("table.task"), `${taskLeft} z-20 border-r border-subtle`)}
                  {head("state", t("table.state"))}
                  {head("priority", t("table.priority"))}
                  <th className={`${headClass} z-10`}>{t("table.assignees")}</th>
                  {head("due", t("table.due"))}
                  {head("hours", t("table.hours"))}
                  {columns.map((p) => head(`p:${p.id}`, p.name))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot, i) => {
                  if ("gap" in slot) return <tr key={`gap-${i}`} aria-hidden style={{ height: slot.gap * ROW_HEIGHT }} />;
                  const r = rows[slot.index];
                  return (
                    <TableRow key={r.id} row={r} index={slot.index} canEdit={canEdit} checked={selected.has(r.id)} locked={bulk !== null} slots={propertySlots} shared={shared} />
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {canEdit && picked.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-subtle bg-surface-1 px-3 py-2 shadow-sm" data-mawesi="table-bulk">
            <span className="text-13 font-medium text-primary">{t("table.selected").replace("{n}", String(picked.length))}</span>
            {bulk === null ? (
              <>
                <div data-mawesi="table-bulk-state">
                  <StateSelect value={null} projectId={projectId} onChange={(id) => void bulkState(id)} variant="select-lg" placeholder={t("table.bulk_state")} />
                </div>
                <div data-mawesi="table-bulk-priority">
                  <PrioritySelect value={null} onChange={(p) => void bulkPriority(p)} variant="select-lg" placeholder={t("table.bulk_priority")} />
                </div>
                <div data-mawesi="table-bulk-assignee">
                  <MemberSelect value={null} projectId={projectId} onChange={(id) => void bulkAssignee(id)} variant="select-lg" placeholder={t("table.bulk_assignee")} />
                </div>
                <select
                  name="bulk-list"
                  aria-label={t("table.bulk_list")}
                  className={`${selectClass} h-8`}
                  value=""
                  onChange={(e) => e.target.value && void bulkList(e.target.value)}
                  data-mawesi="table-bulk-list"
                >
                  <option value="">{t("table.bulk_list")}</option>
                  {tree.folders.map((f) => (
                    <optgroup key={f.name} label={f.name}>
                      {f.lists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  {tree.loose.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <button type="button" className={bulkButton} onClick={() => setSelected(new Set())} data-mawesi="table-bulk-clear">
                  {t("table.bulk_clear")}
                </button>
              </>
            ) : (
              <span className="text-13 text-secondary">
                {t("table.bulk_running").replace("{done}", String(bulk.done)).replace("{n}", String(bulk.total))}
              </span>
            )}
          </div>
        )}
      </div>
      <MawesiConfirm
        isOpen={toConfirm !== null}
        onClose={() => setToConfirm(null)}
        onConfirm={() => {
          void toConfirm?.run();
          setToConfirm(null);
        }}
        isSubmitting={false}
        title={t("table.bulk_confirm_title").replace("{n}", String(toConfirm?.total ?? 0))}
        body={t("table.bulk_confirm_body")}
        confirmText={t("table.bulk_confirm")}
        confirmingText={t("worklog.saving")}
        cancelText={t("worklog.cancel")}
      />
    </>
  );
});

export default ProjectTablePage;
