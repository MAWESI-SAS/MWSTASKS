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
 */
import { useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import { Link, useParams, useSearchParams } from "react-router";
import useSWR from "swr";
import { ArrowDown, ArrowUp, Check, Download } from "../../ui/icons";
import { withoutDependencyToast } from "../../dependencies/blocked-toast";
import { groupModules } from "../../folders/group";
import { useT } from "../../i18n";
import { apiError } from "../../lib/api-error";
import { createSaveQueue } from "../../lib/save-queue";
import {
  Button, ButtonAvatars, DateSelect, EUserPermissions, Input, MemberSelect, PageHead, PrioritySelect, StateSelect, TOAST_TYPE,
  getDate, renderFormattedPayloadDate, setToast, useMember, useModule, useProject, useUserPermissions, useUserProfile,
} from "../../plane";
import { PropertyEditor } from "../../properties/property-editor";
import type { TIssuePriorities } from "../../plane";
import type { TProperty, TValue } from "../../properties/service";
import { LinkChip } from "../../properties/link-chip";
import { propertyService } from "../../properties/service";
import { CONFIRM_ABOVE, runLimited } from "../../table/bulk";
import { currentLinks, issueService, moduleService, tableService } from "../../table/service";
import type { TPropValue, TTableProperty, TTableRow } from "../../table/service";
import { useProjectTypes } from "../../types/use-types";
import { MawesiConfirm } from "../../ui/confirm";
import { LoadError } from "../../ui/load-error";
import { cell, downloadCSV } from "../../worklog/csv";
import { formatMinutes } from "../../worklog/format";

const selectClass = "block h-9 rounded-md border border-subtle bg-surface-1 px-2 text-13 text-primary";

type SortKey = "id" | "name" | "state" | "priority" | "due" | "hours" | `p:${string}`;
const PRIORITY_ORDER: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 };
type TIssuePatch = Partial<Pick<TTableRow, "state_id" | "priority" | "assignee_ids" | "target_date">>;
/** Guarda una tarea de un cambio en grupo. Puede devolver cómo quedó en el servidor. */
type TBulkSave = (r: TTableRow) => Promise<Partial<TTableRow> | void>;
/** Pedidos a la vez en un cambio en grupo. */
const BULK_LIMIT = 5;
const bulkButton = "flex h-8 items-center rounded-md border border-subtle px-3 text-13 text-primary hover:bg-layer-1";

const ProjectTablePage = observer(function ProjectTablePage() {
  const t = useT();
  const { workspaceSlug = "", projectId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const moduleId = params.get("module") ?? "";
  const closed = params.get("closed") === "1";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "id", desc: true });
  const { getPartialProjectById } = useProject();
  const moduleStore = useModule();
  const { getUserDetails } = useMember();
  const { data: profile } = useUserProfile();
  const identifier = getPartialProjectById(projectId)?.identifier ?? "";
  const { getProjectRoleByWorkspaceSlugAndProjectId } = useUserPermissions();
  const role = getProjectRoleByWorkspaceSlugAndProjectId(workspaceSlug, projectId);
  const canEdit = role === EUserPermissions.ADMIN || role === EUserPermissions.MEMBER;
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [queue] = useState(createSaveQueue);
  const [toConfirm, setToConfirm] = useState<{ total: number; run: () => Promise<void> } | null>(null);
  // Otra lista u otro proyecto: la marca anterior ya no aplica.
  useEffect(() => setSelected(new Set()), [workspaceSlug, projectId, moduleId, closed]);

  const { data, error, isLoading, mutate } = useSWR(
    workspaceSlug && projectId ? ["mawesi-table", workspaceSlug, projectId, moduleId, closed] : null,
    () => tableService.table(workspaceSlug, projectId, { ...(moduleId ? { module: moduleId } : {}), ...(closed ? { closed: "1" as const } : {}) }),
    { revalidateOnFocus: false }
  );
  const tree = groupModules(moduleStore.getProjectModuleDetails(projectId) ?? []);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const { types } = useProjectTypes(workspaceSlug, projectId);
  // Lista filtrada con tipo: solo las columnas de los campos de ese tipo (como el panel de la tarea).
  const listType = moduleId ? types.find((ty) => ty.module_ids.includes(moduleId)) : undefined;
  const allProps = data?.properties ?? [];
  const props = listType ? listType.property_ids.map((id) => allProps.find((p) => p.id === id)).filter((p): p is TTableProperty => !!p) : allProps;
  const states = data?.states ?? {};
  const optionName = useMemo(() => {
    const m = new Map<string, { name: string; color: string }>();
    props.forEach((p) => p.options.forEach((o) => m.set(o.id, o)));
    return m;
  }, [props]);

  const text = (p: TTableProperty, v: TPropValue): string => {
    if (v === null || v === undefined) return "";
    if (p.type === "select") return optionName.get(String(v))?.name ?? "";
    if (p.type === "multi_select") return (v as string[]).map((id) => optionName.get(id)?.name ?? "").filter(Boolean).join(", ");
    if (p.type === "member") return getUserDetails(String(v))?.display_name ?? "";
    if (p.type === "checkbox") return v ? "✓" : "";
    return String(v);
  };

  const sortValue = (r: TTableRow): string | number => {
    if (sort.key === "id") return r.sequence_id;
    if (sort.key === "name") return r.name.toLowerCase();
    if (sort.key === "state") return r.state_id ? (states[r.state_id]?.name ?? "") : "";
    if (sort.key === "priority") return PRIORITY_ORDER[r.priority] || "";
    if (sort.key === "due") return r.target_date ?? "";
    if (sort.key === "hours") return r.minutes;
    const p = props.find((x) => `p:${x.id}` === sort.key);
    const v = p ? r.values[p.id] : null;
    return p?.type === "number" && typeof v === "number" ? v : p ? text(p, v ?? null).toLowerCase() : "";
  };

  /**
   * Cambia un dato de la fila en pantalla al instante y lo guarda; si el servidor lo rechaza, vuelve atrás solo ese dato
   * (`put` lo pone en la fila que se ve en ese momento). Así no se pierde otro cambio hecho mientras tanto.
   */
  const edit = async <V,>(row: TTableRow, name: string, before: V, value: V, put: (r: TTableRow, v: V) => TTableRow, save: () => Promise<V>) => {
    const show = (v: V) => mutate((d) => d && { ...d, rows: d.rows.map((x) => (x.id === row.id ? put(x, v) : x)) }, { revalidate: false });
    void show(value);
    const r = await queue(`${row.id}:${name}`, before, save);
    if (r.latest) await show(r.ok ? r.value : (r.saved as V));
    if (!r.ok) setToast({ type: TOAST_TYPE.ERROR, title: t("table.save_error"), message: apiError(r.error, "") || undefined });
  };
  const patchIssue = <K extends keyof TIssuePatch>(row: TTableRow, key: K, value: TTableRow[K]) =>
    edit(row, key, row[key], value, (r, v) => ({ ...r, [key]: v }), async () => {
      await issueService.patchIssue(workspaceSlug, projectId, row.id, { [key]: value });
      return value;
    });
  const patchValue = (row: TTableRow, propId: string, value: TValue) =>
    edit(
      row,
      propId,
      row.values[propId] ?? null,
      value as TPropValue,
      (r, v) => ({ ...r, values: { ...r.values, [propId]: v } }),
      async () => ((await propertyService.setValues(workspaceSlug, projectId, row.id, { [propId]: value }))[propId] ?? null) as TPropValue
    );
  const asProperty = (p: TTableProperty): TProperty => ({ ...p, description: "" });

  const q = query.trim().toLowerCase();
  const rows = (data?.rows ?? [])
    .filter((r) => !q || r.name.toLowerCase().includes(q) || `${identifier}-${r.sequence_id}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const x = sortValue(a);
      const y = sortValue(b);
      const empty = (v: string | number) => v === "" ? 1 : 0; // vacíos siempre al final
      if (empty(x) !== empty(y)) return empty(x) - empty(y);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.desc ? -c : c;
    });

  // Solo cuentan las marcadas que se ven (la búsqueda puede esconder alguna).
  const picked = rows.filter((r) => selected.has(r.id));
  const allPicked = rows.length > 0 && picked.length === rows.length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allPicked ? new Set() : new Set(rows.map((r) => r.id)));

  /**
   * Cambio en grupo: las marcadas que cambian (`targets`) se ven al instante con `next`; `save` guarda cada una.
   * Lo que devuelve `save` (si devuelve algo) es lo que quedó en el servidor y reemplaza a `next`.
   * Las que el servidor rechaza vuelven a como estaban y quedan marcadas.
   */
  const bulkApply = async (targets: TTableRow[], next: (r: TTableRow) => Partial<TTableRow>, save: TBulkSave) => {
    const setRows = (list: TTableRow[], patch: (r: TTableRow) => Partial<TTableRow>) => {
      const m = new Map(list.map((r) => [r.id, patch(r)]));
      return (d: typeof data) => d && { ...d, rows: d.rows.map((x) => (m.has(x.id) ? { ...x, ...m.get(x.id) } : x)) };
    };
    await mutate(setRows(targets, next), { revalidate: false });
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
    if (stored.size) await mutate(setRows(targets.filter((r) => stored.has(r.id)), (r) => stored.get(r.id) ?? {}), { revalidate: false });
    const ok = targets.length - failed.length;
    if (failed.length) {
      await mutate(setRows(failed, (r) => r), { revalidate: false });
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

  const head = (key: SortKey, label: string, className = "") => (
    <th className={`sticky top-0 z-10 bg-surface-1 px-3 py-2 text-left text-11 font-medium text-secondary ${className}`}>
      <button
        type="button"
        className="flex items-center gap-1 whitespace-nowrap hover:text-primary"
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }))}
      >
        {label}
        {sort.key === key && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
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
        r.assignee_ids.map((id) => getUserDetails(id)?.display_name ?? "").join(", "),
        r.target_date ?? "",
        (r.minutes / 60).toFixed(2).replace(".", ","),
        ...props.map((p) => text(p, r.values[p.id] ?? null)),
      ]
        .map(cell)
        .join(";")
    );
    downloadCSV("﻿" + [header.map(cell).join(";"), ...lines].join("\r\n"), `tabla_${identifier}.csv`);
  };

  const valueCell = (p: TTableProperty, v: TPropValue | undefined) => {
    if (v === null || v === undefined) return null;
    if (p.type === "url") return <LinkChip url={String(v)} className="max-w-full" />;
    if (p.type === "checkbox") return v ? <Check className="size-4" /> : null;
    if (p.type === "member") return <ButtonAvatars showTooltip userIds={String(v)} size="sm" />;
    if (p.type === "select" || p.type === "multi_select") {
      const ids = p.type === "select" ? [String(v)] : (v as string[]);
      return (
        <div className="flex flex-wrap gap-1">
          {ids.map((id) => {
            const o = optionName.get(id);
            return o ? (
              <span key={id} className="inline-flex items-center gap-1 rounded-sm border-[0.5px] border-strong px-1.5 text-11">
                <span className="size-2 rounded-full" style={{ backgroundColor: o.color || "#94a3b8" }} />
                {o.name}
              </span>
            ) : null;
          })}
        </div>
      );
    }
    return <span>{String(v)}</span>;
  };

  return (
    <>
      <PageHead title={t("table.title")} />
      <div className="flex h-full w-full flex-col gap-3 overflow-hidden p-4" data-mawesi="table">
        <div className="flex flex-wrap items-end gap-3 [&_input]:h-9">
          <label className="space-y-1">
            <span className="block text-13 text-secondary">{t("table.list")}</span>
            <select name="module" className={selectClass} value={moduleId} onChange={(e) => setParam("module", e.target.value)}>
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
            <Input name="search" value={query} placeholder={t("table.search")} onChange={(e) => setQuery(e.target.value)} className="w-full" />
          </label>
          <label className="flex h-9 items-center gap-2 text-13">
            <input type="checkbox" name="closed" checked={closed} onChange={(e) => setParam("closed", e.target.checked ? "1" : "")} />
            {t("table.closed")}
          </label>
          <span className="flex h-9 items-center text-13 text-secondary" data-mawesi="table-count">
            {rows.length} {t("table.count")}
          </span>
          <Button type="button" variant="secondary" size="lg" prependIcon={<Download />} onClick={exportCSV} disabled={!rows.length} data-mawesi="table-export">
            {t("table.export")}
          </Button>
        </div>
        {data?.truncated && <p className="text-13 text-warning-primary">{t("table.truncated")}</p>}
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-subtle">
          {error && !data ? (
            <div className="p-4">
              <LoadError onRetry={() => mutate()} />
            </div>
          ) : isLoading ? (
            <p className="p-4 text-13 text-tertiary">{t("table.loading")}</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-13 text-tertiary">{t("table.empty")}</p>
          ) : (
            <table className="w-full border-collapse text-13">
              <thead>
                <tr className="border-b border-subtle">
                  {canEdit && (
                    <th className="sticky left-0 top-0 z-20 w-10 min-w-10 bg-surface-1 px-3 py-2">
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
                  {head("id", "ID", `${idLeft} z-20 w-24 min-w-24`)}
                  {head("name", t("table.task"), `${taskLeft} z-20 min-w-72 max-w-72 border-r border-subtle`)}
                  {head("state", t("table.state"))}
                  {head("priority", t("table.priority"))}
                  <th className="sticky top-0 z-10 bg-surface-1 px-3 py-2 text-left text-11 font-medium text-secondary">{t("table.assignees")}</th>
                  {head("due", t("table.due"))}
                  {head("hours", t("table.hours"))}
                  {props.map((p) => head(`p:${p.id}`, p.name, "min-w-32"))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const state = r.state_id ? states[r.state_id] : undefined;
                  const code = `${identifier}-${r.sequence_id}`;
                  return (
                    <tr key={r.id} className="group border-b border-subtle hover:bg-layer-1" data-mawesi="table-row">
                      {/* ID y Tarea fijas a la izquierda: al editar columnas de la derecha se sigue viendo qué tarea es. */}
                      {canEdit && (
                        <td className="sticky left-0 z-[5] w-10 min-w-10 bg-surface-1 px-3 py-1.5 group-hover:bg-layer-1">
                          <input
                            type="checkbox"
                            name="select-row"
                            aria-label={`${t("table.select_row")} ${code}`}
                            checked={selected.has(r.id)}
                            onChange={() => toggle(r.id)}
                            disabled={bulk !== null}
                            data-mawesi="table-select"
                          />
                        </td>
                      )}
                      <td className={`sticky ${idLeft} z-[5] w-24 min-w-24 whitespace-nowrap bg-surface-1 px-3 py-1.5 text-tertiary group-hover:bg-layer-1`}>{code}</td>
                      <td className={`sticky ${taskLeft} z-[5] min-w-72 max-w-72 border-r border-subtle bg-surface-1 px-3 py-1.5 group-hover:bg-layer-1`}>
                        <Link to={`/${workspaceSlug}/browse/${code}/`} className="line-clamp-2 hover:underline">
                          {r.name}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-3 py-1" data-mawesi="cell-state">
                        {canEdit ? (
                          <StateSelect
                            value={r.state_id}
                            projectId={projectId}
                            onChange={(state_id) => void patchIssue(r, "state_id", state_id)}
                            variant="select-ghost-md"
                            className="max-w-40"
                          />
                        ) : (
                          state && (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="size-2 rounded-full" style={{ backgroundColor: state.color || "#94a3b8" }} />
                              {state.name}
                            </span>
                          )
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1" data-mawesi="cell-priority">
                        <PrioritySelect
                          value={r.priority}
                          onChange={(priority) => void patchIssue(r, "priority", priority)}
                          variant="select-ghost-md"
                          disabled={!canEdit}
                        />
                      </td>
                      <td className="px-3 py-1" data-mawesi="cell-assignees">
                        {canEdit ? (
                          <div className="h-7">
                            <MemberSelect
                              projectId={projectId}
                              value={r.assignee_ids}
                              onChange={(assignee_ids) => void patchIssue(r, "assignee_ids", assignee_ids)}
                              variant="select-ghost-md"
                              showLabel={false}
                              placeholder=""
                              multiple
                            />
                          </div>
                        ) : (
                          r.assignee_ids.length > 0 && <ButtonAvatars showTooltip userIds={r.assignee_ids} size="sm" />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1" data-mawesi="cell-due">
                        {canEdit ? (
                          <DateSelect
                            value={getDate(r.target_date) ?? null}
                            onChange={(d) => void patchIssue(r, "target_date", d ? (renderFormattedPayloadDate(d) ?? null) : null)}
                            minDate={getDate(r.start_date)}
                            weekStartsOn={profile?.start_of_the_week}
                            variant="select-ghost-md"
                            placeholder=""
                            clearable
                          />
                        ) : (
                          (r.target_date ?? "")
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5">{r.minutes ? formatMinutes(r.minutes) : ""}</td>
                      {props.map((p) => (
                        <td key={p.id} className="min-w-40 max-w-64 px-1 py-1" title={text(p, r.values[p.id] ?? null)} data-mawesi={`cell-prop-${p.type}`} data-mawesi-field={p.name}>
                          {canEdit ? (
                            <PropertyEditor
                              prop={asProperty(p)}
                              value={(r.values[p.id] ?? null) as TValue}
                              projectId={projectId}
                              onSave={(v) => void patchValue(r, p.id, v)}
                            />
                          ) : (
                            <div className="truncate px-2">{valueCell(p, r.values[p.id])}</div>
                          )}
                        </td>
                      ))}
                    </tr>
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
