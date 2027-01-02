/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * La franja de la tarea: en qué está el empleado AI y a quién espera. Se ve en la página y en la vista rápida, con los dos
 * diseños, y solo si un empleado AI tiene que ver con la tarea.
 */
import { useEffect, useRef } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { useT } from "../i18n";
import { calculateTimeAgo, useIssueDetail, useUser } from "../plane";
import { Face } from "../ui/face";
import { lineOf } from "./agent-line";
import { agentService } from "./agent-service";

type Props = { workspaceSlug: string; projectId: string; issueId: string };

const names = (list: string[], type: "conjunction" | "disjunction") => new Intl.ListFormat(document.documentElement.lang || "es", { type }).format(list);

export const AgentStrip = observer(function AgentStrip({ workspaceSlug, projectId, issueId }: Props) {
  const t = useT();
  const { data: me } = useUser();
  const { issue: issues, comment } = useIssueDetail();
  const issue = issues.getIssueById(issueId);
  const { data, mutate } = useSWR(
    issue && !issue.archived_at ? ["mawesi-agent", workspaceSlug, projectId, issueId] : null,
    () => agentService.status(workspaceSlug, projectId, issueId),
    { shouldRetryOnError: false, refreshInterval: 60_000 } // un invitado puede recibir 403: se queda sin franja
  );

  // Al cambiar el estado, los responsables o los comentarios. El historial lo escribe el worker de Plane un momento después.
  const comments = comment.getCommentsByIssueId(issueId)?.length;
  const version = issue && comments !== undefined ? `${issue.state_id}|${issue.assignee_ids?.join()}|${comments}` : null;
  const seen = useRef(version);
  useEffect(() => {
    const was = seen.current;
    seen.current = version;
    if (!was || !version || was === version) return;
    const ids = [600, 2500, 6000].map((ms) => window.setTimeout(() => void mutate(), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [version, mutate]);

  const status = data?.status;
  if (!status) return null;
  const nameOf = (id: string) => data.people[id]?.name ?? t("waiting.someone");
  const { label, text, mine, at } = lineOf(status, me?.id);
  const people = names(status.people.map(nameOf), status.asked ? "conjunction" : "disjunction");
  return (
    <div className="mw-agent" data-state={status.state} data-mine={mine || undefined} data-mawesi="agent-strip">
      <Face name={nameOf(status.agent)} avatar={data.people[status.agent]?.avatar_url} ai />
      <p>
        <strong>{t(label)}</strong>
        <span>{t(text).replace("{agent}", nameOf(status.agent)).replace("{people}", people)}</span>
      </p>
      {at && <time dateTime={at}>{status.state === "working" ? t("agent.last").replace("{when}", calculateTimeAgo(at)) : calculateTimeAgo(at)}</time>}
    </div>
  );
});
