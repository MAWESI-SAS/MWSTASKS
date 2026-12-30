/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * "Pasar a…": deja la tarea en manos de una sola persona o empleado AI, con una nota opcional que queda como comentario.
 * Usa las mismas acciones de Plane que el selector de responsables, así que el historial y los avisos son los de siempre.
 */
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { observer } from "mobx-react";
import { useT } from "../i18n";
import { apiError } from "../lib/api-error";
import { Button, Input, TOAST_TYPE, TextArea, setToast, useIssueDetail, useMember, useUser } from "../plane";
import { MODAL_WIDTH, MawesiModal } from "../ui/modal";
import { Face } from "./face";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  agents: string[];
  /** Quienes ya la tuvieron, del último al primero: suelen ser a quienes se devuelve. */
  before: string[];
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const noteHtml = (note: string) =>
  note.trim().split(/\n+/).map((line) => `<p>${escapeHtml(line)}</p>`).join("");

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const PassForm = observer(function PassForm({ onClose, workspaceSlug, projectId, issueId, agents, before }: Props) {
  const t = useT();
  const id = useId();
  const { issue: issues, updateIssue, createComment, removeComment } = useIssueDetail();
  const { getUserDetails, project } = useMember();
  const { data: me } = useUser();
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  /** Si la tarea ya pasó y falló la nota: a quién pasó y quiénes la tenían, para reintentar solo lo que falta. */
  const [given, setGiven] = useState<{ to: string; from: string[] }>();
  const issue = issues.getIssueById(issueId);
  if (!issue) return null;

  const current = given?.from ?? issue.assignee_ids ?? [];
  const rank = (userId: string) => (before.includes(userId) ? before.indexOf(userId) : before.length);
  const everyone = (project.getProjectMemberIds(projectId, false) ?? [])
    .flatMap((userId) => {
      const u = getUserDetails(userId);
      if (!u || (current.length === 1 && current[0] === userId)) return [];
      return [{ id: userId, name: `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || u.display_name, avatar: u.avatar_url, ai: agents.includes(userId) }];
    })
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  const shown = everyone.filter((p) => p.id === to || plain(p.name).includes(plain(query.trim())));
  const groups = [
    { key: "people", title: t("pass.people"), list: shown.filter((p) => !p.ai) },
    { key: "ai", title: t("pass.ai"), list: shown.filter((p) => p.ai) },
  ].filter((g) => g.list.length);
  const chosen = everyone.find((p) => p.id === to);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosen || saving) return;
    setSaving(true);
    let passed = given?.to === chosen.id;
    try {
      if (!passed) {
        await updateIssue(workspaceSlug, projectId, issueId, { assignee_ids: [chosen.id] });
        setGiven({ to: chosen.id, from: current });
        passed = true;
      }
      const comment = note.trim() ? await createComment(workspaceSlug, projectId, issueId, { comment_html: noteHtml(note) }) : null;
      onClose();
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: t("pass.done").replace("{name}", chosen.name),
        actionItems: [
          {
            label: t("pass.undo"),
            onClick: () => {
              void (async () => {
                try {
                  await updateIssue(workspaceSlug, projectId, issueId, { assignee_ids: current });
                  if (comment) await removeComment(workspaceSlug, projectId, issueId, comment.id);
                  setToast({ type: TOAST_TYPE.SUCCESS, title: t("pass.undone") });
                } catch (err) {
                  setToast({ type: TOAST_TYPE.ERROR, title: apiError(err, t("pass.undo_error")) });
                }
              })();
            },
          },
        ],
      });
    } catch (err) {
      // Si falló la nota, el texto sigue en pantalla para volver a intentarlo.
      setToast({ type: TOAST_TYPE.ERROR, title: passed ? t("pass.note_error").replace("{name}", chosen.name) : apiError(err, t("pass.error")) });
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 p-5" data-mawesi="design-pass-form">
      <div>
        <h2 className="font-heading text-18 font-bold text-primary">{current.length ? t("pass.title") : t("pass.title_first")}</h2>
        <p className="mt-1 line-clamp-2 text-13 text-secondary">{issue.name}</p>
      </div>
      {everyone.length > 8 && <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("pass.search")} aria-label={t("pass.search")} />}
      <div className="mw-choices" role="radiogroup" aria-label={t("pass.title")}>
        {groups.map((g) => (
          <fieldset key={g.key}>
            <legend>{g.title}</legend>
            {g.list.map((p) => (
              <label key={p.id}>
                <input type="radio" name={id} value={p.id} checked={to === p.id} onChange={() => setTo(p.id)} />
                <Face name={p.name} avatar={p.avatar} ai={p.ai} />
                <span>{p.id === me?.id ? t("pass.me").replace("{name}", p.name) : p.name}</span>
              </label>
            ))}
          </fieldset>
        ))}
        {!groups.length && <p className="p-3 text-13 text-secondary">{t("pass.nobody")}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="text-13 font-medium text-primary">
          {t("pass.note")}
        </label>
        <TextArea id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t("pass.note_hint")} />
      </div>
      {current.length > 1 && <p className="text-13 text-secondary">{t("pass.replaces").replace("{n}", String(current.length))}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t("worklog.cancel")}
        </Button>
        <Button type="submit" disabled={!chosen || saving} loading={saving}>
          {current.length ? t("pass.submit") : t("pass.submit_first")}
        </Button>
      </div>
    </form>
  );
});

export const PassDialog = (props: Props) => (
  <MawesiModal isOpen={props.isOpen} onClose={props.onClose} width={MODAL_WIDTH.LG}>
    {props.isOpen && <PassForm {...props} />}
  </MawesiModal>
);
