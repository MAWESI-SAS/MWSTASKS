/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Revisión de un cronómetro olvidado (más de 10 h, ver `needsReview`): muestra el formulario de horas con el día en que
 * arrancó y el tiempo contado, para corregirlo antes de guardar. Cerrar sin guardar lo deja andando.
 */
import { useMemo } from "react";
import { useT } from "../i18n";
import { formatMinutes, localDate } from "./format";
import { refreshAfterStop, timerService } from "./timer";
import type { TTimer } from "./timer";
import { WorklogModal } from "./worklog-modal";

type Props = { workspaceSlug: string; timer: TTimer | null; onClose: () => void; onSaved?: () => Promise<unknown> };

export function TimerReview({ workspaceSlug, timer, onClose, onSaved }: Props) {
  const t = useT();
  const draft = useMemo(() => {
    if (!timer) return undefined;
    const started = new Date(timer.started_at);
    return { minutes: Math.max(1, Math.round((Date.now() - started.getTime()) / 60_000)), date: localDate(started), note: timer.description };
  }, [timer]);
  if (!timer || !draft) return null;
  return (
    <WorklogModal
      isOpen
      onClose={onClose}
      draft={draft}
      notice={t("timer.review").replace("{time}", formatMinutes(draft.minutes)).replace("{task}", `${timer.project_identifier}-${timer.issue_sequence}`)}
      save={(data) => timerService.stop(workspaceSlug, data)}
      onSaved={async () => {
        await refreshAfterStop(workspaceSlug, timer);
        await onSaved?.();
      }}
      workspaceSlug={workspaceSlug}
      projectId={timer.project_id}
      issueId={timer.issue_id}
    />
  );
}
