/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Tiempos de una tarea en su detalle: el plazo del SLA (si la tarea tiene) y cuánto pasó en cada estado. Son dos bloques
 * con el mismo pedido. El tiempo por estado sale del historial de Plane: cuenta desde que la tarea está en MWSTASKS.
 */
import { observer } from "mobx-react";
import { useT } from "../i18n";
import { useIssueDetail } from "../plane";
import { formatMinutes } from "../worklog/format";
import { STATUS_CLASS, dueText, slaText } from "./format";
import { useIssueSla } from "./use-sla";

type Props = { workspaceSlug: string; projectId: string; issueId: string };

const useTimes = ({ workspaceSlug, projectId, issueId }: Props) => {
  const { issue } = useIssueDetail();
  const current = issue.getIssueById(issueId);
  return useIssueSla(workspaceSlug, projectId, issueId, `${current?.state_id ?? ""}|${current?.priority ?? ""}`).data;
};

export const SlaDeadline = observer(function SlaDeadline(props: Props) {
  const t = useT();
  const sla = useTimes(props)?.sla;
  if (!sla) return null;
  return (
    <div data-mawesi="sla-deadline">
      <div className={`space-y-0.5 rounded-md border-[0.5px] px-2 py-1.5 text-13 ${STATUS_CLASS[sla.status]}`} data-status={sla.status}>
        <div className="font-medium">{slaText(sla, t)}</div>
        <div className="text-11 text-secondary">
          {t("sla.due")}: {dueText(sla.due_at)} · {t("sla.target")}: {formatMinutes(sla.target_minutes)}
        </div>
      </div>
    </div>
  );
});

export const StateTimes = observer(function StateTimes(props: Props) {
  const t = useT();
  const states = useTimes(props)?.states;
  if (!states?.length) return null;
  return (
    <div data-mawesi="state-times" className="space-y-2">
      <h5 className="text-body-xs-medium">{t("sla.states")}</h5>
      <table className="w-full text-13">
        <thead>
          <tr className="text-11 text-tertiary">
            <th className="py-0.5 text-left font-normal">{t("sla.state")}</th>
            <th className="py-0.5 text-right font-normal">{t("sla.business")}</th>
            <th className="py-0.5 text-right font-normal">{t("sla.calendar")}</th>
          </tr>
        </thead>
        <tbody>
          {states.map((s) => (
            <tr key={s.state} data-mawesi="sla-state">
              <td className="py-0.5">
                {s.state}
                {s.visits > 1 && <span className="text-11 text-tertiary"> ×{s.visits}</span>}
              </td>
              <td className="py-0.5 text-right">{formatMinutes(s.business_minutes)}</td>
              <td className="py-0.5 text-right text-secondary">{formatMinutes(s.minutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
