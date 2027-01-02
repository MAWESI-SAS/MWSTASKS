/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Lo que se está leyendo en "Te toca": de qué tarea es, qué se dijo, por qué está acá y qué se puede hacer.
 */
import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import type { FormEvent, Ref } from "react";
import { Link } from "react-router";
import useSWR from "swr";
import type { TPerson } from "../design/trip-service";
import { useT } from "../i18n";
import type { TKey } from "../i18n";
import { Input, TextArea, renderFormattedDate, renderFormattedPayloadDate, useTranslation } from "../plane";
import { Face } from "../ui/face";
import { Files } from "./files";
import { ago } from "./logic";
import { waitingService } from "./service";
import type { TItem } from "./service";
import type { TActions } from "./use-actions";
import { useDecisionKeys } from "./use-decision-keys";

const Comment = lazy(() => import("./comment"));

type TMode = "reply" | "back" | "date" | null;
type Props = {
  ws: string;
  me: string;
  item: TItem;
  people: Record<string, TPerson>;
  actions: TActions;
  /** Lo escrito y sin mandar. Lo guarda la página: al mirar otra tarea y volver, sigue ahí. */
  draft: string;
  onDraft: (text: string) => void;
  onDone: () => void;
  titleRef: Ref<HTMLHeadingElement>;
};

const useSaid = (ws: string, item: TItem) => {
  const id = item.comment?.id;
  return useSWR(id ? ["mawesi-waiting-comment", id] : null, () => waitingService.comment(ws, item, id ?? ""), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
};

const Said = ({ ws, item, said }: { ws: string; item: TItem; said: ReturnType<typeof useSaid> }) => {
  const t = useT();
  const { data, error, mutate } = said;
  if (error)
    return (
      <p role="alert">
        {t("waiting.comment_error")}{" "}
        <button type="button" className="mw-turn-link" onClick={() => void mutate()}>
          {t("settings.retry")}
        </button>
      </p>
    );
  if (data === undefined) return <div className="mw-turn-wait" />;
  return (
    <Suspense fallback={<div className="mw-turn-wait" />}>
      <Comment ws={ws} projectId={item.project_id} id={item.comment?.id ?? ""} html={data} />
    </Suspense>
  );
};

export const Pane = ({ ws, me, item, people, actions, draft, onDraft, onDone, titleRef }: Props) => {
  const t = useT();
  const { currentLocale } = useTranslation();
  const id = useId();
  const [mode, setMode] = useState<TMode>(item.group === "ask" ? "reply" : null);
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const who = item.comment?.actor ? people[item.comment.actor] : undefined;
  const name = who?.name ?? t("waiting.someone");
  const today = renderFormattedPayloadDate(new Date()) ?? "";
  const said = useSaid(ws, item);
  const decides = item.group === "review";

  // Al abrir un formulario, el cursor va al campo. La respuesta ya está abierta al llegar: ahí no se mueve nada.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current && mode) field.current?.querySelector<HTMLElement>("textarea, input")?.focus();
    first.current = false;
  }, [mode]);

  const act = async (work: () => Promise<boolean>) => {
    if (saving) return;
    setSaving(true);
    const done = await work();
    setSaving(false);
    if (done) onDone();
  };
  const refuse = (key: TKey) => {
    setError(t(key));
    field.current?.querySelector<HTMLElement>("textarea, input")?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "date") {
      if (!date || date < today) return refuse("waiting.date_empty");
      return void act(() => actions.changeDate(item, date));
    }
    if (!draft.trim()) return refuse(mode === "back" ? "waiting.back_empty" : "waiting.reply_empty");
    void act(() => (mode === "back" ? actions.sendBack(item, draft) : actions.reply(item, draft, name)));
  };
  const close = () => {
    setMode(null);
    setError("");
  };

  const approve = () => void act(() => actions.approve(item));
  const back = () => setMode("back");
  // Con el teclado no se decide sobre lo que todavía no se ve.
  const ready = decides && !mode && !saving && (!item.comment || said.data !== undefined);
  useDecisionKeys(ready ? { approve: item.approve ? approve : undefined, back: item.send_back ? back : undefined } : null);

  const open = (
    <Link to={`/${ws}/browse/${item.key}/`} className="mw-turn-button">
      {t("waiting.open")}
    </Link>
  );
  const button = (label: TKey, onClick: () => void, main = false, key?: string) => (
    <button type="button" className="mw-turn-button" data-main={main || undefined} disabled={saving} onClick={onClick} aria-keyshortcuts={key}>
      {t(label)}
      {key && <kbd aria-hidden="true">{key}</kbd>}
    </button>
  );

  return (
    <>
      <div className="mw-turn-read">
        <p className="mw-turn-meta">
          <span>{item.key}</span>
          <span>{item.project}</span>
          <span>{item.state}</span>
          {item.group === "due" && item.target_date && <span data-late>{t("home.late").replace("{date}", renderFormattedDate(item.target_date) ?? item.target_date)}</span>}
        </p>
        <h2 ref={titleRef} tabIndex={-1}>
          {item.name}
        </h2>
        {item.comment ? (
          <article className="mw-turn-said">
            <Face name={name} avatar={who?.avatar_url} ai={!!who?.is_ai} />
            <div>
              <header>
                <b>{item.comment.actor === me ? t("home.you") : name}</b> <time dateTime={item.comment.created_at}>{ago(item.comment.created_at, currentLocale)}</time>
              </header>
              <Said key={item.comment.id} ws={ws} item={item} said={said} />
            </div>
          </article>
        ) : (
          <p className="mw-turn-quiet">{t("waiting.no_comment")}</p>
        )}
        {(decides || item.group === "free") && <Files ws={ws} item={item} />}
      </div>
      <div className="mw-turn-do">
        <p className="mw-turn-quiet">
          {t(`waiting.why_${item.group}`).replace("{state}", item.state)}
          {decides && !item.approve && ` ${t("waiting.no_approve")}`}
        </p>
        {mode ? (
          <form onSubmit={submit} noValidate>
            <label htmlFor={id}>{mode === "date" ? t("waiting.date_label") : mode === "back" ? t("waiting.back_label").replace("{name}", name) : t("waiting.reply_label")}</label>
            <div ref={field}>
              {mode === "date" ? (
                <Input id={id} type="date" min={today} value={date} hasError={!!error} aria-invalid={!!error} aria-describedby={`${id}-e`} onChange={(e) => setDate(e.target.value)} />
              ) : (
                <TextArea id={id} rows={3} value={draft} hasError={!!error} aria-invalid={!!error} aria-describedby={`${id}-e`} onChange={(e) => onDraft(e.target.value)} />
              )}
            </div>
            <p id={`${id}-e`} className="mw-turn-error" role="alert">
              {error}
            </p>
            <div className="mw-turn-buttons">
              <button type="submit" className="mw-turn-button" data-main disabled={saving}>
                {t(mode === "date" ? "waiting.date_save" : mode === "back" ? "waiting.send_back" : "waiting.reply")}
              </button>
              {mode === "reply" ? open : button("worklog.cancel", close)}
            </div>
          </form>
        ) : (
          <div className="mw-turn-buttons">
            {decides && item.approve && button("waiting.approve", approve, true, "A")}
            {decides && item.send_back && button("waiting.send_back", back, false, "D")}
            {item.group === "due" && button("waiting.date", () => setMode("date"), true)}
            {item.group === "free" && button("waiting.take", () => void act(() => actions.take(item, me)), true)}
            {open}
          </div>
        )}
      </div>
    </>
  );
};
