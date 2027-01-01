/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que se puede hacer desde "Te toca". Todo pasa por los mismos pedidos que usa Plane en la tarea: historial, avisos,
 * permisos y dependencias son los de siempre. Cada acción se puede deshacer desde su aviso.
 */
import { withoutDependencyToast } from "../dependencies/blocked-toast";
import { useT } from "../i18n";
import type { TKey } from "../i18n";
import { apiError } from "../lib/api-error";
import { noteHtml } from "../lib/note-html";
import { IssueCommentService, IssueService, TOAST_TYPE, renderFormattedDate, setToast } from "../plane";
import { undoToast } from "../ui/undo-toast";
import { keyOf } from "./logic";
import type { TItem, TWaiting } from "./service";

type TDone = { title: string; undo: () => Promise<unknown> };
const issues = new IssueService();
const comments = new IssueCommentService();
// Los servicios de Plane rechazan con el cuerpo de la respuesta, sin el resto del error.
const reason = (err: unknown, fallback: string) => apiError({ response: { data: err } }, fallback);

/** Lo que la persona tenía a la vista al decidir: en qué estado está, de quién es y qué fue lo último que se dijo. */
const seenOf = (i: TItem) => JSON.stringify([i.state_id, i.assignee_ids, i.comment?.id]);

/** `reload` trae la lista de nuevo y la devuelve. Cada acción dice si se hizo. */
export const useActions = (ws: string, reload: () => Promise<TWaiting | undefined>) => {
  const t = useT();
  const patch = (item: TItem, data: Parameters<IssueService["patchIssue"]>[3]) =>
    withoutDependencyToast(() => issues.patchIssue(ws, item.project_id, item.id, data));
  const say = (item: TItem, text: string) => comments.createIssueComment(ws, item.project_id, item.id, { comment_html: noteHtml(text) });
  const unsay = (item: TItem, id: string) => comments.deleteIssueComment(ws, item.project_id, item.id, id);

  const warn = (title: string) => setToast({ type: TOAST_TYPE.WARNING, title });

  const undo = async (item: TItem, back: TDone["undo"]) => {
    try {
      await back();
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("waiting.undone").replace("{key}", item.key) });
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: reason(err, t("waiting.undo_error")) });
    }
    await reload();
  };

  /** `fixed`: la acción decide sobre lo que se leyó y pisa el estado o los responsables: antes comprueba que todo siga igual. */
  const run = async (item: TItem, fixed: boolean, work: () => Promise<TDone>): Promise<boolean> => {
    try {
      if (fixed) {
        const now = (await reload())?.items.find((i) => keyOf(i) === keyOf(item));
        if (!now || seenOf(now) !== seenOf(item)) {
          warn(t("waiting.changed").replace("{key}", item.key));
          return false;
        }
      }
      const done = await work();
      undoToast(done.title, t("pass.undo"), () => undo(item, done.undo));
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: reason(err, t("waiting.error")) });
      return false;
    }
    await reload();
    return true;
  };

  const count = (items: TItem[], one: TKey, many: TKey) =>
    items.length === 1 ? t(one).replace("{key}", items[0].key).replace("{state}", items[0].approve?.name ?? "") : t(many).replace("{n}", String(items.length));

  /** De a una, para no cargar el servidor con muchas a la vez. Devuelve las que no se pudieron. */
  const each = async (items: TItem[], work: (item: TItem) => Promise<unknown>) => {
    const left: TItem[] = [];
    for (const item of items) await work(item).catch(() => left.push(item));
    return left;
  };

  const undoMany = async (items: TItem[]) => {
    const left = await each(items, (item) => patch(item, { state_id: item.state_id }));
    const back = items.filter((i) => !left.includes(i));
    if (back.length) setToast({ type: TOAST_TYPE.SUCCESS, title: count(back, "waiting.undone", "waiting.undone_many") });
    if (left.length) setToast({ type: TOAST_TYPE.ERROR, title: t("waiting.undo_left").replace("{keys}", left.map((i) => i.key).join(", ")) });
    await reload();
  };

  return {
    /** Las marcadas, como estaban al marcarlas. Lo que cambió desde entonces no se aprueba. Dice si se aprobó alguna. */
    approveMany: async (items: TItem[]): Promise<boolean> => {
      const now = await reload().catch(() => undefined);
      if (!now) {
        setToast({ type: TOAST_TYPE.ERROR, title: t("waiting.error") });
        return false;
      }
      const same = new Map(now.items.map((i) => [keyOf(i), seenOf(i)]));
      const fixed = items.filter((i) => same.get(keyOf(i)) === seenOf(i));
      const refused = await each(fixed, (item) => patch(item, { state_id: item.approve?.id }));
      const done = fixed.filter((i) => !refused.includes(i));
      const left = items.filter((i) => !done.includes(i));
      if (done.length) undoToast(count(done, "waiting.done_state", "waiting.done_many"), t("pass.undo"), () => undoMany(done));
      if (left.length) warn(t("waiting.left").replace("{keys}", left.map((i) => i.key).join(", ")));
      await reload();
      return done.length > 0;
    },
    reply: (item: TItem, text: string, name: string) =>
      run(item, false, async () => {
        const comment = await say(item, text);
        return { title: t("waiting.done_reply").replace("{name}", name), undo: () => unsay(item, comment.id) };
      }),
    approve: (item: TItem) =>
      run(item, true, async () => {
        await patch(item, { state_id: item.approve?.id });
        return { title: t("waiting.done_state").replace("{key}", item.key).replace("{state}", item.approve?.name ?? ""), undo: () => patch(item, { state_id: item.state_id }) };
      }),
    /** Primero el comentario: el empleado AI toma la tarea al cambiar el estado y ya tiene que saber qué falta. */
    sendBack: (item: TItem, text: string) =>
      run(item, true, async () => {
        const comment = await say(item, text);
        try {
          await patch(item, { state_id: item.send_back?.id });
        } catch (err) {
          // Sin el cambio de estado, el comentario solo sacaría la tarea de la lista. El texto sigue en pantalla.
          await unsay(item, comment.id).catch(() => undefined);
          throw err;
        }
        return {
          title: t("waiting.done_back").replace("{key}", item.key).replace("{state}", item.send_back?.name ?? ""),
          undo: () => patch(item, { state_id: item.state_id }).then(() => unsay(item, comment.id)),
        };
      }),
    changeDate: (item: TItem, date: string) =>
      run(item, false, async () => {
        await patch(item, { target_date: date });
        return { title: t("waiting.done_date").replace("{key}", item.key).replace("{date}", renderFormattedDate(date) ?? date), undo: () => patch(item, { target_date: item.target_date }) };
      }),
    take: (item: TItem, me: string) =>
      run(item, true, async () => {
        await patch(item, { assignee_ids: [...item.assignee_ids, me] });
        return { title: t("waiting.done_take").replace("{key}", item.key), undo: () => patch(item, { assignee_ids: item.assignee_ids }) };
      }),
  };
};
export type TActions = ReturnType<typeof useActions>;
