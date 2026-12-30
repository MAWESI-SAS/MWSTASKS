/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Aviso flotante abajo al centro (a la derecha tapaba el panel de horas) mientras hay un cronómetro andando (como la barra de ClickUp).
 */
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Square, Timer, X } from "../ui/icons";
import { useT } from "../i18n";
import { apiError } from "../lib/api-error";
import { TOAST_TYPE, setToast } from "../plane";
import { MawesiConfirm } from "../ui/confirm";
import { needsReview } from "./format";
import { refreshAfterStop, timerService, useElapsed, useTimer } from "./timer";
import { TimerReview } from "./timer-review";

type Props = { /** En la banda del diseño nuevo, en vez del aviso flotante. */ inBand?: boolean };

export const RunningTimer = ({ inBand = false }: Props) => {
  const t = useT();
  const { workspaceSlug = "" } = useParams();
  const { timer } = useTimer(workspaceSlug);
  const elapsed = useElapsed(timer?.started_at);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  if (!timer) return null;

  const run = async (action: "stop" | "discard") => {
    setBusy(true);
    try {
      await (action === "stop" ? timerService.stop(workspaceSlug) : timerService.discard(workspaceSlug));
      await refreshAfterStop(workspaceSlug, timer);
      if (action === "stop") setToast({ type: TOAST_TYPE.SUCCESS, title: t("timer.saved") });
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: apiError(err, t("timer.error")) });
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const code = `${timer.project_identifier}-${timer.issue_sequence}`;
  return (
    <div
      data-mawesi="running-timer"
      className={
        inBand
          ? "mw-timer"
          : "fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg border border-subtle bg-surface-1 px-3 py-2 text-13 shadow-raised-200"
      }
    >
      <Timer className="h-4 w-4 shrink-0 text-accent-primary" aria-label={t("timer.running")} />
      <Link
        to={`/${workspaceSlug}/browse/${code}/`}
        className="min-w-0 max-w-56 truncate hover:underline"
        title={timer.issue_name}
      >
        <span className="font-medium">{code}</span> {!inBand && timer.issue_name}
      </Link>
      <span className="font-mono tabular-nums">{elapsed}</span>
      <button type="button" disabled={busy} onClick={() => (needsReview(timer.started_at) ? setReviewing(true) : void run("stop"))} aria-label={t("timer.stop")} title={t("timer.stop")} className="rounded p-1 text-danger-primary hover:bg-layer-1 disabled:opacity-50">
        <Square className="h-3.5 w-3.5 fill-current" />
      </button>
      <button type="button" disabled={busy} onClick={() => setConfirming(true)} aria-label={t("timer.discard")} title={t("timer.discard")} className="rounded p-1 text-tertiary hover:bg-layer-1 disabled:opacity-50" data-mawesi="timer-discard">
        <X className="h-3.5 w-3.5" />
      </button>
      <MawesiConfirm
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => run("discard")}
        isSubmitting={busy}
        title={t("timer.discard_title")}
        body={t("timer.discard_body").replace("{time}", elapsed).replace("{task}", code)}
        confirmText={t("timer.discard")}
        confirmingText={t("worklog.deleting")}
        cancelText={t("worklog.cancel")}
      />
      <TimerReview workspaceSlug={workspaceSlug} timer={reviewing ? timer : null} onClose={() => setReviewing(false)} />
    </div>
  );
};
