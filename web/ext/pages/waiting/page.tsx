/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * "Te toca": lo que espera por la persona en todos sus proyectos, para leerlo y resolverlo sin abrir cada tarea. A la
 * izquierda la lista; a la derecha lo que se está leyendo. Las reglas están en backend/plane_mawesi/waiting.py.
 */
import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "react-router";
import type { TPerson } from "../../design/trip-service";
import { useT } from "../../i18n";
import { PageHead, renderFormattedDate, useTranslation, useUser } from "../../plane";
import { Face } from "../../ui/face";
import { LoadError } from "../../ui/load-error";
import { ago, arrange, inOrder, keyOf, nextOf } from "../../waiting/logic";
import type { TTab } from "../../waiting/logic";
import { Pane } from "../../waiting/pane";
import type { TItem } from "../../waiting/service";
import { useActions } from "../../waiting/use-actions";
import { useWaiting } from "../../waiting/use-waiting";
import "../../waiting/waiting.css";

type TRowProps = { item: TItem; person: TPerson | undefined; on: boolean; onPick: () => void; marked: boolean; onMark?: (on: boolean) => void };

const Row = ({ item, person, on, onPick, marked, onMark }: TRowProps) => {
  const t = useT();
  const { currentLocale } = useTranslation();
  const name = person?.name ?? t("waiting.someone");
  const due = item.group === "due";
  return (
    <li data-on={on || undefined}>
      {onMark && (
        <label>
          <input type="checkbox" checked={marked} aria-label={t("waiting.mark").replace("{key}", item.key)} onChange={(e) => onMark(e.target.checked)} />
        </label>
      )}
      <button type="button" aria-current={on || undefined} onClick={onPick} data-mawesi="waiting-item" data-key={item.key}>
        <Face name={name} avatar={person?.avatar_url} ai={!!person?.is_ai} />
        <span>
          <b>{item.name}</b>
          <small>
            <span>{due ? item.project : name}</span>
            {due && item.target_date ? (
              <span data-late>{t("home.late").replace("{date}", renderFormattedDate(item.target_date) ?? item.target_date)}</span>
            ) : (
              item.comment && <span>{ago(item.comment.created_at, currentLocale)}</span>
            )}
          </small>
        </span>
        <em>{item.key}</em>
      </button>
    </li>
  );
};

const WaitingPage = observer(function WaitingPage() {
  const t = useT();
  const { workspaceSlug: ws = "" } = useParams();
  const { data: user } = useUser();
  const { data, error, mutate } = useWaiting(ws);
  const actions = useActions(ws, () => mutate());
  const [tab, setTab] = useState<TTab>("mine");
  const [picked, setPicked] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** Lo marcado para aprobar junto, tal como estaba al marcarlo. */
  const [marks, setMarks] = useState<Record<string, TItem>>({});
  const [approving, setApproving] = useState(false);
  /** Cuenta lo resuelto: con cada cosa, el foco pasa al título de la siguiente. */
  const [settled, setSettled] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const pane = useRef<HTMLElement>(null);
  const seen = useRef<TItem[]>([]);
  const me = user?.id ?? "";

  const list = inOrder(data?.items ?? [], tab);
  // Lo elegido puede haberse ido (se resolvió, o lo resolvió alguien más): queda abierto lo que ocupa su lugar.
  const item = list.find((i) => keyOf(i) === picked) ?? nextOf(seen.current, list, picked);
  const current = item ? keyOf(item) : "";
  useEffect(() => {
    seen.current = list;
    if (current !== picked) setPicked(current);
  });
  useEffect(() => {
    if (settled) title.current?.focus({ preventScroll: true });
  }, [settled]);
  // Los avisos los dibuja Plane fuera de esta pantalla: con la marca, en el celular salen encima de los botones (waiting.css).
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-mw-turn", "");
    return () => root.removeAttribute("data-mw-turn");
  }, []);

  const pick = (key: string) => {
    setPicked(key);
    // En una columna, lo que se lee está arriba de la lista.
    if (window.matchMedia("(max-width: 820px)").matches) pane.current?.scrollIntoView({ block: "start" });
  };
  const show = (next: TTab) => {
    seen.current = [];
    setTab(next);
    setPicked("");
  };
  const done = (was: TItem) => {
    setDrafts(({ [keyOf(was)]: _, ...rest }) => rest);
    if (was.group === "free") {
      setTab("mine");
      setPicked(`review:${was.id}`);
    }
    setSettled((n) => n + 1);
  };

  const marked = list.flatMap((i) => marks[keyOf(i)] ?? []);
  const approveMarked = async () => {
    setApproving(true);
    const some = await actions.approveMany(marked);
    setApproving(false);
    setMarks({});
    if (some) setSettled((n) => n + 1);
  };

  const { groups, old } = arrange(data?.items ?? [], tab);
  const people = data?.people ?? {};
  const row = (i: TItem) => {
    const key = keyOf(i);
    // En una vencida nadie pide nada: es de la persona que mira.
    const person = people[(i.group === "due" ? me : i.comment?.actor) ?? ""];
    const mark = (on: boolean) => setMarks(({ [key]: _, ...rest }) => (on ? { ...rest, [key]: i } : rest));
    const canMark = i.group === "review" && !!i.approve && !approving;
    return <Row key={key} item={i} person={person} on={key === current} onPick={() => pick(key)} marked={key in marks} onMark={canMark ? mark : undefined} />;
  };
  const { mine = 0, free = 0 } = data?.counts ?? {};

  return (
    <>
      <PageHead title={t("nav.waiting")} />
      <div className="mw-turn" data-mawesi="waiting">
        <header className="mawesi-topbar mw-turn-band">
          <h1>{t("nav.waiting")}</h1>
          <p>{data && (mine === 1 ? t("waiting.sum_one") : mine ? t("waiting.sum").replace("{n}", String(mine)) : t("waiting.sum_none"))}</p>
          <div role="group" aria-label={t("waiting.tabs")}>
            {(["mine", "free"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => show(k)} data-mawesi={`waiting-tab-${k}`}>
                {t(`waiting.${k}`)} {data && <span>{k === "mine" ? mine : free}</span>}
              </button>
            ))}
          </div>
        </header>
        {error && !data && (
          <div className="mw-turn-empty">
            <LoadError onRetry={() => mutate()} />
          </div>
        )}
        {data && !list.length && (
          <div className="mw-turn-empty" data-mawesi="waiting-empty">
            <h2>{t("waiting.all_done")}</h2>
            <p>{t(tab === "mine" ? "waiting.none_mine" : "waiting.none_free")}</p>
          </div>
        )}
        {data && list.length > 0 && (
          <div className="mw-turn-cols">
            <div className="mw-turn-list">
              {groups.map(({ group, list: rows }) => (
                <section key={group} data-mawesi={`waiting-${group}`}>
                  <h2>
                    {t(`waiting.group_${group}`)} <small>{rows.length}</small>
                  </h2>
                  <ul>{rows.map(row)}</ul>
                </section>
              ))}
              {!groups.length && <p className="mw-turn-quiet">{t("waiting.only_old")}</p>}
              {old.length > 0 && (
                <details data-mawesi="waiting-old">
                  <summary>{t("waiting.old").replace("{n}", String(old.length))}</summary>
                  <ul>{old.map(row)}</ul>
                </details>
              )}
              {marked.length > 0 && (
                <div className="mw-turn-marked" role="group" aria-label={t("waiting.marked_group")} data-mawesi="waiting-marked">
                  <b role="status">{marked.length === 1 ? t("waiting.marked_one") : t("waiting.marked").replace("{n}", String(marked.length))}</b>
                  <button type="button" className="mw-turn-button" data-main disabled={approving} onClick={() => void approveMarked()}>
                    {t(approving ? "waiting.approving" : "waiting.approve_marked")}
                  </button>
                  <button type="button" className="mw-turn-button" disabled={approving} onClick={() => setMarks({})}>
                    {t("waiting.unmark")}
                  </button>
                </div>
              )}
            </div>
            <section ref={pane} className="mw-turn-pane" aria-label={item?.name ?? t("waiting.pick")} data-mawesi="waiting-pane">
              {item ? (
                <Pane
                  key={current}
                  ws={ws}
                  me={me}
                  item={item}
                  people={people}
                  actions={actions}
                  draft={drafts[current] ?? ""}
                  onDraft={(text) => setDrafts((d) => ({ ...d, [current]: text }))}
                  onDone={() => done(item)}
                  titleRef={title}
                />
              ) : (
                <p className="mw-turn-quiet mw-turn-read">{t("waiting.pick")}</p>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
});

export default WaitingPage;
