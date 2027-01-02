/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { mutate as globalMutate } from "swr";
import { Calendar, CircleDot, Hash, Link2, ListChecks, Plus, Shapes, ToggleLeft, Type, UserRound } from "../ui/icons";
import type { IconType } from "../ui/icons";
import { FieldRow } from "../ui/field-row";
import { useT } from "../i18n";
import { apiError } from "../lib/api-error";
import { createSaveQueue } from "../lib/save-queue";
import { TOAST_TYPE, setToast, useIssueDetail } from "../plane";
import { typeService } from "../types/service";
import { useIssueType, useProjectTypes } from "../types/use-types";
import { useWorklogPermissions } from "../worklog/use-worklogs";
import { GhostSelect, PropertyEditor } from "./property-editor";
import { propertyService } from "./service";
import type { TProperty, TPropertyType, TValue, TValues } from "./service";
import { issueValuesKey, useIssueValues, useProjectProperties } from "./use-properties";

const ICONS: Record<TPropertyType, IconType> = {
  text: Type, url: Link2, number: Hash, date: Calendar, checkbox: ToggleLeft, select: CircleDot, multi_select: ListChecks, member: UserRound,
};

/** Sin valor. Un "No" elegido en un campo Sí/No es un valor. */
const isEmpty = (v: TValue | undefined) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

type Props = {
  workspaceSlug: string;
  projectId: string;
  /** Con `key={issueId}` en quien lo dibuja: qué campos quedaron desplegados es de cada tarea. */
  issueId: string;
  disabled?: boolean;
  /** Va a la derecha del título (menú "⋯" de la tarea). */
  action?: ReactNode;
};

export const PropertiesPanel = observer(function PropertiesPanel({ workspaceSlug, projectId, issueId, disabled, action }: Props) {
  const t = useT();
  const { canWrite } = useWorklogPermissions(workspaceSlug, projectId);
  const { properties } = useProjectProperties(workspaceSlug, projectId);
  const { types } = useProjectTypes(workspaceSlug, projectId);
  const { issueType, mutate: mutateType } = useIssueType(workspaceSlug, projectId, issueId);
  const { values, loaded } = useIssueValues(workspaceSlug, projectId, issueId);
  const { fetchActivities } = useIssueDetail();
  const [queue] = useState(createSaveQueue);
  const [expanded, setExpanded] = useState(false);
  // Los que se tocaron acá quedan a la vista aunque se vacíen: si no, desaparecen mientras se los corrige.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());

  if (!canWrite) return null;
  // Los campos llegan después que el menú "⋯": con y sin ellos se dibuja la misma estructura. Si cambiara, React desmontaría
  // el menú y se cerraría solo, con la persona eligiendo.
  const hasFields = properties.length > 0 || types.length > 0;
  if (!hasFields && !action) return null;

  /** Se ve al instante y se guarda en orden; si el servidor lo rechaza, vuelve solo ese campo. */
  const save = async (propertyId: string, value: TValue) => {
    // La clave de esta tarea: si al llegar la respuesta el panel ya muestra otra, no se mezclan.
    const key = issueValuesKey(workspaceSlug, projectId, issueId);
    const show = (v: TValue) => globalMutate(key, (now?: TValues) => ({ ...now, [propertyId]: v }), { revalidate: false });
    const before = values[propertyId] ?? null;
    setTouched((now) => new Set(now).add(propertyId));
    void show(value);
    const r = await queue(`${issueId}:${propertyId}`, before, async () => {
      const saved = await propertyService.setValues(workspaceSlug, projectId, issueId, { [propertyId]: value });
      return saved[propertyId] ?? null;
    });
    if (r.latest) await show(r.ok ? r.value : (r.saved as TValue));
    if (r.ok) fetchActivities(workspaceSlug, projectId, issueId).catch(() => undefined);
    else setToast({ type: TOAST_TYPE.ERROR, title: t("fields.value_error"), message: apiError(r.error, "") || undefined });
  };

  const changeType = async (typeId: string) => {
    try {
      await mutateType(await typeService.setOfIssue(workspaceSlug, projectId, issueId, typeId || null), { revalidate: false });
      fetchActivities(workspaceSlug, projectId, issueId).catch(() => undefined);
    } catch (e: unknown) {
      setToast({ type: TOAST_TYPE.ERROR, title: apiError(e, t("worklog.error")) });
    }
  };

  // Con tipo: solo sus campos, en su orden. Sin tipo: todos (como antes de existir los tipos).
  const byId = new Map(properties.map((p) => [p.id, p]));
  const shown = issueType?.property_ids ? issueType.property_ids.map((id) => byId.get(id)).filter((p): p is TProperty => !!p) : properties;
  const empty = shown.filter((p) => isEmpty(values[p.id]) && !touched.has(p.id));
  // Uno solo ocupa lo mismo que el botón para mostrarlo.
  const foldable = empty.length > 1;
  const visible = !loaded ? [] : foldable && !expanded ? shown.filter((p) => !empty.includes(p)) : shown;
  const current = types.find((x) => x.id === issueType?.type_id);
  const auto = issueType?.source && issueType.source !== "issue" && current ? `${t("types.auto")}: ${current.name}` : t("types.auto");

  return (
    <div data-mawesi={hasFields ? "properties-panel" : undefined}>
      <div className={`flex min-h-7 items-center gap-2 ${hasFields ? "justify-between" : "justify-end"}`}>
        {hasFields && <h5 className="text-body-xs-medium">{t("fields.title")}</h5>}
        {action}
      </div>
      <div className={`grid gap-x-6 gap-y-2 @lg:grid-cols-2 ${hasFields ? "mt-2" : ""} ${disabled ? "opacity-60" : ""}`}>
        {types.length > 0 && (
          <div data-mawesi-field="__type" data-type={current?.name ?? ""} data-source={issueType?.source ?? ""}>
            <FieldRow icon={Shapes} name={t("types.field_label")} description={current?.description}>
              <GhostSelect value={issueType?.source === "issue" ? (issueType.type_id ?? "") : ""} disabled={disabled} label={t("types.field_label")} onSave={changeType} testId="type">
                <option value="">{auto}</option>
                {types.map((ty) => (
                  <option key={ty.id} value={ty.id}>
                    {ty.name}
                  </option>
                ))}
              </GhostSelect>
            </FieldRow>
          </div>
        )}
        {visible.map((p) => (
          <div key={p.id} data-mawesi-field={p.name}>
            <FieldRow icon={ICONS[p.type]} name={p.name} description={p.description}>
              <PropertyEditor prop={p} value={values[p.id] ?? null} projectId={projectId} disabled={disabled} onSave={(v) => save(p.id, v)} />
            </FieldRow>
          </div>
        ))}
      </div>
      {loaded && foldable && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="mt-2 flex h-7.5 items-center gap-1.5 rounded-sm text-body-xs-regular text-accent-primary hover:underline"
          data-mawesi="fields-toggle"
        >
          {!expanded && <Plus className="size-4" />}
          {expanded ? t("fields.hide_empty") : t("fields.show_empty").replace("{n}", String(empty.length))}
        </button>
      )}
    </div>
  );
});
