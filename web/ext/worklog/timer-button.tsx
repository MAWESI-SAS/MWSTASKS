/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Botón ▶ / ■ del cronómetro dentro del panel de horas de una tarea.
 */
import { useState } from "react";
import { Play, Square } from "../ui/icons";
import { useT } from "../i18n";
import { apiError } from "../lib/api-error";
import { TOAST_TYPE, setToast } from "../plane";
import { formatMinutes, needsReview } from "./format";
import { refreshAfterStop, timerService, useElapsed, useTimer } from "./timer";
import type { TTimer } from "./timer";
import { TimerReview } from "./timer-review";

type Props = { workspaceSlug: string; projectId: string; issueId: string; onStopped: () => Promise<void> };

export const TimerButton = ({ workspaceSlug, projectId, issueId, onStopped }: Props) => {
  const t = useT();
  const { timer, refresh } = useTimer(workspaceSlug);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<TTimer | null>(null);
  const here = timer?.issue_id === issueId;
  const elapsed = useElapsed(here ? timer?.started_at : undefined);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await refresh();
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: apiError(err, t("timer.error")) });
    } finally {
      setBusy(false);
    }
  };
  const start = () =>
    run(async () => {
      const previous = timer;
      const { stopped } = await timerService.start(workspaceSlug, projectId, issueId);
      if (!previous || !stopped.length) return;
      await refreshAfterStop(workspaceSlug, previous);
      const saved = formatMinutes(stopped.reduce((s, w) => s + w.duration_minutes, 0));
      const task = `${previous.project_identifier}-${previous.issue_sequence}`;
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("timer.previous_saved").replace("{time}", saved).replace("{task}", task) });
    });
  const stop = () =>
    run(async () => {
      await timerService.stop(workspaceSlug);
      await onStopped();
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("timer.saved") });
    });
  // Parar este, o arrancar otro (que guarda el anterior): si quedó olvidado, primero se revisa.
  const toggle = () => (timer && needsReview(timer.started_at) ? setReview(timer) : void (here ? stop() : start()));

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={toggle}
        data-mawesi={here ? "timer-stop" : "timer-start"}
        className={`flex h-7 items-center gap-1 rounded-md border border-subtle px-1.5 text-13 disabled:opacity-50 ${
          here ? "font-medium text-danger-primary hover:bg-layer-1" : "text-secondary hover:bg-layer-1 hover:text-primary"
        }`}
      >
        {here ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5" />}
        {here ? `${t("timer.stop")} · ${elapsed}` : t("timer.start")}
      </button>
      <TimerReview
        workspaceSlug={workspaceSlug}
        timer={review}
        onClose={() => setReview(null)}
        onSaved={() => (review?.issue_id === issueId ? onStopped() : start())}
      />
    </>
  );
};
