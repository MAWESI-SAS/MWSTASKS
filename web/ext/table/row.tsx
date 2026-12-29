/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Una fila de la Tabla. `observer` la deja quieta mientras no cambien sus datos: por eso las funciones que recibe son
 * siempre las mismas y toman la fila como argumento. Mide `ROW_HEIGHT` justo (nada de adentro puede pasar de 39 px, con su
 * margen): de eso sale qué filas se dibujan.
 */
import { observer } from "mobx-react";
import { Link } from "react-router";
import {
  ButtonAvatars, DateSelect, MemberSelect, PrioritySelect, StateSelect, getDate, renderFormattedPayloadDate, useMember,
} from "../plane";
import { LinkChip } from "../properties/link-chip";
import { PropertyEditor } from "../properties/property-editor";
import type { TProperty, TValue } from "../properties/service";
import { useT } from "../i18n";
import { Check } from "../ui/icons";
import { formatMinutes } from "../worklog/format";
import { cellText } from "./rows";
import type { TOption } from "./rows";
import type { TPropValue, TTable, TTableRow } from "./service";
import type { TSlot } from "./window";
import { ROW_HEIGHT } from "./window";

export type TIssuePatch = Partial<Pick<TTableRow, "state_id" | "priority" | "assignee_ids" | "target_date">>;

/** Lo que es igual para todas las filas. */
export type TRowShared = {
  workspaceSlug: string;
  projectId: string;
  identifier: string;
  columns: TProperty[];
  states: TTable["states"];
  options: Map<string, TOption>;
  weekStartsOn: React.ComponentProps<typeof DateSelect>["weekStartsOn"];
  onPatch: <K extends keyof TIssuePatch>(row: TTableRow, key: K, value: TTableRow[K]) => void;
  onValue: (row: TTableRow, propId: string, value: TValue) => void;
  onToggle: (id: string) => void;
  onFocusRow: (id: string) => void;
  onFocusProperty: (index: number) => void;
};

type TCells = { row: TTableRow; canEdit: boolean; shared: TRowShared };
type Props = TCells & {
  index: number;
  checked: boolean;
  locked: boolean;
  /** Columnas de campos que se dibujan. */
  slots: TSlot[];
};

function ReadValue({ prop, value, options }: { prop: TProperty; value: TPropValue | undefined; options: Map<string, TOption> }) {
  if (value === null || value === undefined) return null;
  if (prop.type === "url") return <LinkChip url={String(value)} className="max-w-full" />;
  if (prop.type === "checkbox") return value ? <Check className="size-4" /> : null;
  if (prop.type === "member") return <ButtonAvatars showTooltip userIds={String(value)} size="sm" />;
  if (prop.type !== "select" && prop.type !== "multi_select") return <span>{String(value)}</span>;
  const ids = prop.type === "select" ? [String(value)] : (value as string[]);
  return (
    <div className="flex gap-1 overflow-hidden">
      {ids.map((id) => {
        const o = options.get(id);
        return o ? (
          <span key={id} className="inline-flex shrink-0 items-center gap-1 rounded-sm border-[0.5px] border-strong px-1.5 text-11">
            <span className="size-2 rounded-full" style={{ backgroundColor: o.color || "#94a3b8" }} />
            {o.name}
          </span>
        ) : null;
      })}
    </div>
  );
}

/** Estado, prioridad, responsables y vencimiento: los menús de Plane. Aparte, para no rehacerlos al desplazar de costado. */
const PlaneCells = observer(function PlaneCells({ row: r, canEdit, shared }: TCells) {
  const t = useT();
  const { projectId, states, weekStartsOn, onPatch } = shared;
  const state = r.state_id ? states[r.state_id] : undefined;
  return (
    <>
        <td className="whitespace-nowrap px-3 py-1" data-mawesi="cell-state">
          {canEdit ? (
            <StateSelect value={r.state_id} projectId={projectId} onChange={(id) => onPatch(r, "state_id", id)} variant="select-ghost-md" className="max-w-full" />
          ) : (
            state && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: state.color || "#94a3b8" }} />
                <span className="truncate">{state.name}</span>
              </span>
            )
          )}
        </td>
        <td className="whitespace-nowrap px-3 py-1" data-mawesi="cell-priority">
          <PrioritySelect value={r.priority} onChange={(priority) => onPatch(r, "priority", priority)} variant="select-ghost-md" disabled={!canEdit} />
        </td>
        <td className="px-3 py-1" data-mawesi="cell-assignees">
          {canEdit ? (
            <div className="h-7">
              <MemberSelect
                projectId={projectId}
                value={r.assignee_ids}
                onChange={(ids) => onPatch(r, "assignee_ids", ids)}
                variant="select-ghost-md"
                showLabel={false}
                placeholder={t("table.assignees")} // no se ve: es el nombre del botón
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
              onChange={(d) => onPatch(r, "target_date", d ? (renderFormattedPayloadDate(d) ?? null) : null)}
              minDate={getDate(r.start_date)}
              weekStartsOn={weekStartsOn}
              variant="select-ghost-md"
              placeholder={t("table.due")} // el nombre del botón; vacío, se ve solo al pasar el mouse
              className="data-placeholder:text-transparent data-placeholder:hover:text-placeholder"
              clearable
            />
          ) : (
            (r.target_date ?? "")
          )}
        </td>
    </>
  );
});

export const TableRow = observer(function TableRow({ row: r, index, canEdit, checked, locked, slots, shared }: Props) {
  const t = useT();
  const { getUserDetails } = useMember();
  const { workspaceSlug, projectId, identifier, columns, options, onValue, onToggle, onFocusRow, onFocusProperty } = shared;
  const code = `${identifier}-${r.sequence_id}`;
  const sticky = "sticky z-[5] bg-surface-1 px-3 py-0.5 group-hover:bg-layer-1";
  return (
    <tr
      className="group border-b border-subtle hover:bg-layer-1"
      style={{ height: ROW_HEIGHT }}
      aria-rowindex={index + 2} // la 1 es el encabezado
      onFocus={() => onFocusRow(r.id)}
      data-mawesi="table-row"
    >
      {/* ID y Tarea fijas a la izquierda: al editar columnas de la derecha se sigue viendo qué tarea es. */}
      {canEdit && (
        <td className={`${sticky} left-0`}>
          <input
            type="checkbox"
            name="select-row"
            aria-label={`${t("table.select_row")} ${code}`}
            checked={checked}
            onChange={() => onToggle(r.id)}
            disabled={locked}
            data-mawesi="table-select"
          />
        </td>
      )}
      <td className={`${sticky} ${canEdit ? "left-10" : "left-0"} whitespace-nowrap text-tertiary`}>{code}</td>
      <td className={`${sticky} ${canEdit ? "left-[8.5rem]" : "left-24"} border-r border-subtle`}>
        <Link to={`/${workspaceSlug}/browse/${code}/`} title={r.name} className="line-clamp-2 leading-4 hover:underline">
          {r.name}
        </Link>
      </td>
      <PlaneCells row={r} canEdit={canEdit} shared={shared} />
      <td className="whitespace-nowrap px-3 py-1">{r.minutes ? formatMinutes(r.minutes) : ""}</td>
      {slots.map((slot, i) => {
        if ("gap" in slot) return <td key={`gap-${i}`} colSpan={slot.gap} />;
        const p = columns[slot.index];
        return (
          <td
            key={p.id}
            className="px-1 py-1"
            title={cellText(p, r.values[p.id], options, (id) => getUserDetails(id)?.display_name ?? "")}
            onFocus={() => onFocusProperty(slot.index)}
            data-mawesi={`cell-prop-${p.type}`}
            data-mawesi-field={p.name}
          >
            {canEdit ? (
              <PropertyEditor
                prop={p}
                value={(r.values[p.id] ?? null) as TValue}
                projectId={projectId}
                label={`${p.name}, ${code}`}
                onSave={(v) => onValue(r, p.id, v)}
              />
            ) : (
              <div className="truncate px-2">
                <ReadValue prop={p} value={r.values[p.id]} options={options} />
              </div>
            )}
          </td>
        );
      })}
    </tr>
  );
});
