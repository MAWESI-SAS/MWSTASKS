/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * "Registradas: 2 h 15 min de 8 h" en el bloque Horas del detalle de la tarea, con lo que falta (como Original Estimate /
 * Remaining / Completed de Azure DevOps). El estimado y el restante se escriben al apretar el lápiz (1h 30m, 1:30, 1.5…).
 * Si el restante no se corrige a mano, es estimado − hecho. La barra muestra hecho contra hecho + restante.
 */
import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Clock, Pencil, Plus, RotateCcw } from "../ui/icons";
import { FieldRow } from "../ui/field-row";
import { useT } from "../i18n";
import { Input, TOAST_TYPE, setToast, useIssueDetail } from "../plane";
import { apiError } from "../lib/api-error";
import { formatMinutes, parseDuration } from "../worklog/format";
import { useIssueTotal } from "../worklog/totals";
import { estimateService } from "./service";
import type { TEstimateInput } from "./service";
import { refreshEstimate, useIssueEstimate } from "./use-estimate";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled?: boolean;
  /** Horas registradas, ya escritas ("2 h 15 min"). Se ven aunque el estimado no cargue. */
  total: string;
};

const asText = (m: number | null | undefined) => (m === null || m === undefined ? "" : formatMinutes(m));

/** Cómo se entendió lo que se está escribiendo ("8" son 8 min, no 8 h). */
const Preview = ({ draft, saved }: { draft: string; saved: string }) => {
  const minutes = draft.trim() !== saved ? parseDuration(draft) : null;
  return minutes === null ? null : (
    <span className="block text-11 text-tertiary" data-mawesi="estimate-preview">
      = {formatMinutes(minutes)}
    </span>
  );
};

export const EstimatePanel = observer(function EstimatePanel({ workspaceSlug, projectId, issueId, disabled, total }: Props) {
  const t = useT();
  const { issue } = useIssueDetail();
  const state = issue.getIssueById(issueId)?.state_id ?? "";
  const minutes = useIssueTotal(workspaceSlug, projectId, issueId);
  const { data, mutate } = useIssueEstimate(workspaceSlug, projectId, issueId, `${state}|${minutes}`);
  const [original, setOriginal] = useState("");
  const [remaining, setRemaining] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setOriginal(asText(data?.original_minutes));
    setRemaining(data?.remaining_is_manual ? asText(data.remaining_minutes) : "");
  }, [data?.original_minutes, data?.remaining_minutes, data?.remaining_is_manual]);

  const save = async (patch: TEstimateInput) => {
    try {
      await mutate(await estimateService.save(workspaceSlug, projectId, issueId, patch), { revalidate: false });
      void refreshEstimate(issueId);
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: apiError(err, t("estimate.error")) });
      setOriginal(asText(data?.original_minutes));
      setRemaining(data?.remaining_is_manual ? asText(data.remaining_minutes) : "");
    }
  };

  /** Al salir del campo: vacío borra; si no se entiende, vuelve a lo guardado. */
  const commit = (raw: string, key: keyof TEstimateInput, saved: number | null) => {
    const value = raw.trim() ? parseDuration(raw) : null;
    if (raw.trim() && value === null) {
      setToast({ type: TOAST_TYPE.ERROR, title: t("estimate.err_duration") });
      return key === "original_minutes" ? setOriginal(asText(saved)) : setRemaining(asText(saved));
    }
    if (value !== saved) void save({ [key]: value });
  };

  const done = data?.completed_minutes ?? 0;
  const left = data?.remaining_minutes ?? 0;
  const pct = done + left > 0 ? Math.min(100, Math.round((done / (done + left)) * 100)) : 0;
  const over = data?.original_minutes != null && done > data.original_minutes;

  const has = data?.original_minutes != null || data?.remaining_minutes != null;
  return (
    <div data-mawesi="estimate-panel" className="space-y-1.5">
      <FieldRow icon={Clock} name={t("worklog.logged")}>
        <div className="flex min-h-7.5 min-w-0 grow items-center gap-1 px-2 text-body-xs-regular">
          <span className="min-w-0">
            <span className="font-medium" data-mawesi="worklog-total">
              {total}
            </span>
            {data?.original_minutes != null && ` ${t("estimate.of")} ${formatMinutes(data.original_minutes)}`}
          </span>
          {data && !disabled && has && (
            <button
              type="button"
              onClick={() => setEditing(!editing)}
              aria-expanded={editing}
              aria-label={t("estimate.edit")}
              title={t("estimate.edit")}
              className="shrink-0 rounded-sm p-1 text-tertiary hover:bg-layer-1 hover:text-primary"
              data-mawesi="estimate-edit"
            >
              <Pencil className="size-3.5" />
            </button>
          )}
        </div>
      </FieldRow>
      {data?.original_minutes != null && (
        <>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-layer-1" role="progressbar" aria-label={t("estimate.title")} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${over ? "bg-danger-primary" : "bg-accent-primary"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className={`text-11 ${over ? "text-danger-primary" : "text-tertiary"}`} data-mawesi="estimate-summary">
            {over ? t("estimate.over") : `${pct}% ${t("estimate.done_pct")} · ${t("estimate.left").replace("{time}", formatMinutes(left))}`}
          </p>
        </>
      )}
      {data?.original_minutes == null && data?.remaining_minutes != null && (
        <p className="text-11 text-tertiary" data-mawesi="estimate-summary">
          {t("estimate.left").replace("{time}", formatMinutes(left))}
        </p>
      )}
      {data && !disabled && !has && !editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex h-7.5 items-center gap-1.5 rounded-sm text-body-xs-regular text-accent-primary hover:underline"
          data-mawesi="estimate-edit"
        >
          <Plus className="size-4" />
          {t("estimate.add")}
        </button>
      )}
      {data && !disabled && editing && (
        <div className="grid max-w-72 grid-cols-2 gap-2 text-13">
          <label className="space-y-0.5">
            <span className="block text-11 text-tertiary">{t("estimate.original")}</span>
            <Input
              name="estimate-original"
              value={original}
              placeholder="—"
              onChange={(e) => setOriginal(e.target.value)}
              onBlur={() => commit(original, "original_minutes", data.original_minutes)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-full"
            />
            <Preview draft={original} saved={asText(data.original_minutes)} />
          </label>
          <label className="space-y-0.5">
            <span className="flex items-center gap-1 text-11 text-tertiary">
              {t("estimate.remaining")}
              {data.remaining_is_manual && (
                <button
                  type="button"
                  title={t("estimate.reset_remaining")}
                  aria-label={t("estimate.reset_remaining")}
                  onClick={() => void save({ remaining_minutes: null })}
                  className="rounded p-0.5 hover:bg-layer-1"
                  data-mawesi="estimate-reset"
                >
                  <RotateCcw className="size-3" />
                </button>
              )}
            </span>
            <Input
              name="estimate-remaining"
              value={remaining}
              placeholder={data.remaining_minutes === null ? "—" : asText(data.remaining_minutes)}
              onChange={(e) => setRemaining(e.target.value)}
              onBlur={() => commit(remaining, "remaining_minutes", data.remaining_is_manual ? data.remaining_minutes : null)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-full"
            />
            <Preview draft={remaining} saved={data.remaining_is_manual ? asText(data.remaining_minutes) : ""} />
          </label>
        </div>
      )}
    </div>
  );
});
