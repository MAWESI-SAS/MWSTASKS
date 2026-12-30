/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * La banda de una tarea: título, datos, recorrido y "Pasar a…". El título y los datos los dibuja Plane (design/slots.ts).
 */
import { useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { useT } from "../i18n";
import { useIssueDetail, useProjectState } from "../plane";
import { ArrowRight } from "../ui/icons";
import { PassDialog } from "./pass-dialog";
import { slotRef } from "./slots";
import { Trip } from "./trip";
import { tripService } from "./trip-service";

export type TTaskBandProps = { workspaceSlug: string; projectId: string; issueId: string; disabled: boolean };

const TaskBand = observer(function TaskBand({ workspaceSlug, projectId, issueId, disabled }: TTaskBandProps) {
  const t = useT();
  const { issue: issues } = useIssueDetail();
  const { getStateById } = useProjectState();
  const [passing, setPassing] = useState(false);
  const title = useMemo(() => slotRef("title", issueId), [issueId]);
  const meta = useMemo(() => slotRef("meta", issueId), [issueId]);
  const issue = issues.getIssueById(issueId);
  const version = `${issue?.state_id}|${(issue?.assignee_ids ?? []).join()}`;
  const { data: trip, error, mutate } = useSWR(["mawesi-trip", workspaceSlug, projectId, issueId], () => tripService.trip(workspaceSlug, projectId, issueId), {
    shouldRetryOnError: false, // un invitado recibe 403: la banda queda sin recorrido
    refreshInterval: 60_000,
  });
  // El historial lo escribe el worker de Plane un momento después del cambio.
  useEffect(() => {
    const ids = [1500, 5000].map((ms) => window.setTimeout(() => void mutate(), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [version, mutate]);
  if (!issue) return null;

  const action = !disabled && (
    <button type="button" className="mw-pass" onClick={() => setPassing(true)} data-mawesi="design-pass">
      <ArrowRight className="size-4" aria-hidden="true" />
      {issue.assignee_ids?.length ? t("pass.open") : t("pass.open_first")}
    </button>
  );
  const before = [...new Set((trip?.segments ?? []).map((s) => s.user_id).reverse())];
  return (
    <div className="mawesi-topbar mw-task" data-mawesi="design-task">
      <div ref={title} className="mw-title" />
      <div ref={meta} className="mw-meta" />
      {!trip && !error && <div className="mw-trip-wait" />}
      {trip?.segments.length ? <Trip trip={trip} group={getStateById(issue.state_id)?.group ?? ""} action={action} /> : (trip || error) && action}
      <PassDialog
        isOpen={passing}
        onClose={() => setPassing(false)}
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        issueId={issueId}
        agents={trip?.agents ?? []}
        before={before}
      />
    </div>
  );
});

export default TaskBand;
