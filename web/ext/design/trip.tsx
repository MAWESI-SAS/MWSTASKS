/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El recorrido de la tarea: una línea que pasa por cada persona (arriba) y cada empleado AI (abajo) que la movió. El
 * ancho de cada tramo sale del tiempo hábil que la tuvo. Es "quién la movió", no "quién la tiene": muchas tareas no
 * tienen responsable. Tocar un tramo abre la lista completa, con fechas.
 */
import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useT } from "../i18n";
import { MODAL_WIDTH, MawesiModal } from "../ui/modal";
import { Button, renderFormattedDate, useTranslation } from "../plane";
import { Face } from "./face";
import { fold, spread, strokes } from "./trip-path";
import type { TPoint } from "./trip-path";
import type { TLeg, TTrip } from "./trip-service";
import { legTime } from "./trip-time";

const WIDE = 760;
const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
};

const End = ({ x, y, group }: { x: number; y: number; group: string }) => (
  <g className="mw-end" data-group={group}>
    <circle cx={x} cy={y} r="13" />
    {group === "completed" && <path d={`m${x - 6} ${y + 0.5} 4.5 4.7 8-9.4`} />}
    {group === "cancelled" && <path d={`m${x - 5} ${y - 5} 10 10m0-10-10 10`} />}
  </g>
);

type Props = { trip: TTrip; group: string; /** "Pasar a…", al final de la línea. */ action: ReactNode };

export const Trip = ({ trip, group, action }: Props) => {
  const t = useT();
  const { currentLocale } = useTranslation();
  const [ref, width] = useWidth();
  const [listing, setListing] = useState(false);
  const { segments, people, day_minutes } = trip;
  const isAi = (leg: TLeg) => !!people[leg.user_id]?.is_ai;
  const nameOf = (leg: TLeg) => people[leg.user_id]?.name ?? t("trip.gone");
  const closed = group === "completed" || group === "cancelled";
  const label = (leg: TLeg, last: boolean) => {
    const time = legTime(leg.minutes, day_minutes, t);
    if (last && closed) return leg.state;
    return `${leg.state}, ${last && leg.minutes > 0 ? t("trip.for").replace("{time}", time) : time}`;
  };

  const vertical = width < WIDE;
  const tail = vertical ? 0 : 210; // lugar del botón
  const room = Math.max(0, width - tail);
  const { items, hidden } = fold(segments, vertical ? 4 : Math.max(3, Math.floor(room / 165)));
  const both = items.some(isAi) && items.some((s) => !isAi(s));
  const up = vertical ? 13 : both || !items.some(isAi) ? 62 : 13;
  const down = vertical ? (both ? 47 : 13) : both ? 136 : 13;
  const sizes = vertical ? items.map(() => 64) : spread(items.map((s) => s.minutes), room, 165);
  const points = sizes.reduce<TPoint[]>((all, size, i) => {
    const from = all[i - 1]?.to ?? (vertical ? 6 : 0);
    return [...all, { from, to: from + size, level: isAi(items[i]) ? down : up }];
  }, []);
  const end = points[points.length - 1];
  const height = vertical ? (end?.to ?? 0) + 14 : both ? 196 : items.some(isAi) ? 74 : 78;
  const at = (i: number) => {
    const p = points[i];
    const ai = isAi(items[i]);
    if (vertical) return { left: both ? 78 : 40, top: p.from - 4, maxWidth: width - (both ? 78 : 40) };
    const shift = i ? 26 : 0;
    // El nombre puede pasar por encima del tramo siguiente si ese está en el otro nivel.
    const next = items.findIndex((s, j) => j > i && isAi(s) === ai);
    return { left: p.from + shift, top: ai ? down + 13 : 0, maxWidth: (next < 0 ? width : points[next].from + 26) - p.from - shift - 12 };
  };
  const when = (iso: string) => {
    const d = new Date(iso);
    return `${renderFormattedDate(d)}, ${d.toLocaleTimeString(currentLocale, { hour: "2-digit", minute: "2-digit" })}`;
  };

  return (
    <section className="mw-trip" ref={ref} aria-label={t("trip.title")} data-mawesi="design-trip">
      {width > 0 && end && (
        <div style={{ height }} className="mw-trip-line">
          <svg width={width} height={height} aria-hidden="true">
            {strokes(points, vertical).map((d, i) => (
              <path key={items[i].since} d={d} data-ai={isAi(items[i]) || undefined} strokeWidth={vertical ? 6 : 8} />
            ))}
            {points.map(
              (p, i) =>
                i > 0 &&
                points[i - 1].level === p.level && (
                  <circle key={items[i].since} className="mw-joint" cx={vertical ? p.level : p.from} cy={vertical ? p.from : p.level} r="8" data-ai={isAi(items[i]) || undefined} />
                )
            )}
            <End x={vertical ? end.level : end.to} y={vertical ? end.to : end.level} group={group} />
          </svg>
          <ol>
            {items.map((leg, i) => (
              <li key={leg.since} style={at(i)}>
                <button type="button" className="mw-leg" onClick={() => setListing(true)} title={t("trip.see_all")}>
                  <Face name={nameOf(leg)} avatar={people[leg.user_id]?.avatar_url} ai={isAi(leg)} />
                  <span>
                    <b>{nameOf(leg)}</b>
                    <small>{label(leg, i === items.length - 1)}</small>
                  </span>
                </button>
                {i === 0 && hidden > 0 && (
                  <button type="button" className="mw-more" onClick={() => setListing(true)} aria-label={t("trip.hidden").replace("{n}", String(hidden))} data-mawesi="design-trip-more">
                    +{hidden}
                  </button>
                )}
              </li>
            ))}
          </ol>
          {!vertical && action && (
            <div className="mw-pass-spot" style={{ left: end.to + 30, top: end.level - 18 }}>
              {action}
            </div>
          )}
        </div>
      )}
      {(vertical || !end) && action}
      <MawesiModal isOpen={listing} onClose={() => setListing(false)} width={MODAL_WIDTH.LG}>
        <div className="flex flex-col gap-4 p-5" data-mawesi="design-trip-list">
          <h2 className="font-heading text-18 font-bold text-primary">{t("trip.steps").replace("{n}", String(segments.length))}</h2>
          <p className="text-13 text-secondary">{t("trip.help")}</p>
          <ol className="mw-legs">
            {segments.map((leg, i) => (
              <li key={leg.since}>
                <Face name={nameOf(leg)} avatar={people[leg.user_id]?.avatar_url} ai={isAi(leg)} />
                <span>
                  <b>{nameOf(leg)}</b>
                  {isAi(leg) && <em>{t("trip.ai")}</em>}
                  <small>
                    {when(leg.since)}. {label(leg, i === segments.length - 1)}
                  </small>
                </span>
              </li>
            ))}
          </ol>
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={() => setListing(false)}>
              {t("detail.close")}
            </Button>
          </div>
        </div>
      </MawesiModal>
    </section>
  );
};
