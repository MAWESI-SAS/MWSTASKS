/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El mapa del Inicio: una línea por tarea, que pasa cada día por la fila de quien la movió. Blanco, personas; lila,
 * empleados AI. En el celular se ven los últimos 3 días y el código de cada tarea.
 */
import { useId, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useT } from "../i18n";
import { useTranslation } from "../plane";
import { Face } from "../ui/face";
import { choose, lay, levelOf, order, points, stays } from "./home-lines";
import type { THome } from "./home-service";
import { strokes } from "./trip-path";
import { useWidth } from "./use-width";

const PITCH = 23;
const GAP = 10;
const CLOSED = ["completed", "cancelled"];
const PHONE_DAYS = 3; // el servidor elige con este número las que manda en `more` (PHONE_DAYS en home.py)
let drawn = false; // la línea se dibuja sola una vez por carga, no cada vez que se vuelve al Inicio

type Props = { ws: string; me: string; home: THome };

export const HomeMap = ({ ws, me, home }: Props) => {
  const t = useT();
  const { currentLocale } = useTranslation();
  const navigate = useNavigate();
  const [ref, width] = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const [first] = useState(() => !drawn && (drawn = true));
  const id = useId();
  const { people } = home;
  const small = width < 760;
  const skip = small ? Math.max(0, home.days.length - PHONE_DAYS) : 0;
  const days = home.days.slice(skip);

  const { tasks, rows, height } = useMemo(() => {
    const seen = choose(home.tasks, home.more ?? [], skip);
    const lines = seen.map(({ path }, i) => stays(path.slice(skip), i));
    const ids = order(lines.flat().map((s) => s.who), me, (who) => !!people[who]?.is_ai);
    const laid = lay(lines, ids, home.days.length - skip, PITCH, GAP);
    const end = laid[laid.length - 1];
    return { tasks: seen.map((task, i) => ({ task, line: lines[i] })), rows: laid, height: end ? end.top + end.height : 0 };
  }, [home, me, people, skip]);

  const left = small ? 40 : 158;
  const right = small ? 92 : Math.min(400, Math.max(230, width * 0.27));
  const edge = width - right;
  const column = (edge - left) / days.length;
  const byWho = new Map(rows.map((r) => [r.who, r]));
  const drawnTasks = tasks
    .map(({ task, line }) => {
      const at = points(line, byWho, PITCH, left, column);
      const live = line.filter((s) => !s.rest).length;
      const closed = CLOSED.includes(task.group);
      // Se destacan las que ahora están en manos de quien mira, no todas las que tocó: serían casi todas.
      return { task, line, live, closed, d: strokes(at), mine: !closed && line[live - 1].who === me, y: at[at.length - 1].level, stop: at[live - 1] };
    })
    .sort((a, b) => Number(a.mine) - Number(b.mine)); // las propias, encima
  const names = (line: { who: string }[]) => [...new Set(line.map((s) => people[s.who]?.name ?? ""))].join(", ");
  const dayName = (iso: string, i: number) =>
    i === days.length - 1 ? t("home.today") : new Date(`${iso}T12:00:00Z`).toLocaleDateString(currentLocale, { weekday: "short", day: "numeric", timeZone: "UTC" });
  const mine = byWho.get(me);
  const some = t(tasks.some(({ task }) => task.yours) ? "home.some_yours" : "home.some");

  // En el celular entran 3 días: puede haber menos tareas que las que llegaron, o ninguna.
  return (
    <>
      {tasks.length > 0 && (
        <h2>
          {t("home.map")} {home.moved > tasks.length && <small>{some.replace("{n}", String(tasks.length)).replace("{m}", String(home.moved))}</small>}
        </h2>
      )}
      <div className="mw-map" ref={ref} style={{ height: tasks.length ? height + 34 : 0 }} data-hot={hot ? "" : undefined} data-first={first || undefined} data-mawesi="design-home-map">
        {width > 0 && tasks.length > 0 && (
          <>
            {mine && <div className="mw-map-me" style={{ top: mine.top - GAP / 2, height: mine.height + GAP }} />}
            <svg width={width} height={height + 34} aria-hidden="true">
              <defs>
                {/* Donde se cruzan, la de abajo se corta: se ve cuál pasa por encima, sobre cualquier fondo. */}
                {drawnTasks.map((_, i) => (
                  <mask key={i} id={`${id}${i}`} maskUnits="userSpaceOnUse" x="0" y="-20" width={width} height={height + 60}>
                    <rect x="0" y="-20" width={width} height={height + 60} fill="#fff" />
                    {drawnTasks.slice(i + 1).map((over) => (
                      <path key={over.task.id} d={over.d.slice(0, over.live).join("")} fill="none" stroke="#000" strokeWidth={over.mine ? 13 : 10} />
                    ))}
                  </mask>
                ))}
              </defs>
              <g className="mw-map-days">
                {days.map((day, i) => (
                  <g key={day}>
                    {i > 0 && <path d={`M${left + i * column} -6V${height + 6}`} />}
                    <text x={left + (i + 0.5) * column} y={height + 28} data-today={i === days.length - 1 || undefined}>
                      {dayName(day, i)}
                    </text>
                  </g>
                ))}
              </g>
              <g className="mw-map-lines">
                {drawnTasks.map(({ task, line, d, live, mine: own }, i) => (
                  <g key={task.id} data-on={hot === task.id || undefined} data-mine={own || undefined} onPointerEnter={() => setHot(task.id)} onPointerLeave={() => setHot(null)} onClick={() => void navigate(`/${ws}/browse/${task.key}/`)}>
                    <g mask={`url(#${id}${i})`}>
                      {d.map((stroke, k) => (
                        <path key={k} d={stroke} data-ai={people[line[k].who]?.is_ai || undefined} data-rest={k >= live || undefined} />
                      ))}
                    </g>
                    <path className="mw-map-hit" d={d.join("")} />
                  </g>
                ))}
              </g>
              {drawnTasks.map(({ task, line, y, stop, closed, live, mine: own }) => (
                <g key={task.id} className="mw-map-end" data-on={hot === task.id || undefined} data-group={task.group} data-mine={own || undefined}>
                  <circle cx={closed ? stop.to : edge} cy={y} r={own ? 8 : 6.5} data-ai={people[line[live - 1].who]?.is_ai || undefined} />
                  {task.group === "completed" && <path d={`m${stop.to - 3.6} ${y + 0.3} 2.7 2.8 4.8-5.6`} />}
                  {task.group === "cancelled" && <path d={`m${stop.to - 2.8} ${y - 2.8} 5.6 5.6m0-5.6-5.6 5.6`} />}
                </g>
              ))}
            </svg>
            {rows.map(({ who, top, height: tall }) => (
              <div key={who} className="mw-map-who" style={{ top: top + tall / 2 }} data-me={who === me || undefined} title={people[who]?.name} aria-hidden="true">
                <Face name={people[who]?.name ?? ""} avatar={people[who]?.avatar_url} ai={!!people[who]?.is_ai} />
                {!small && <span>{who === me ? t("home.you") : people[who]?.name}</span>}
              </div>
            ))}
            <ol>
              {drawnTasks.map(({ task, line, y, closed, mine: own }) => (
                <li key={task.id} style={{ left: edge + 16, top: y, maxWidth: right - 16 }}>
                  <Link
                    to={`/${ws}/browse/${task.key}/`}
                    title={`${task.key} ${task.name}`}
                    data-mine={own || undefined}
                    data-closed={closed || undefined}
                    data-on={hot === task.id || undefined}
                    onPointerEnter={() => setHot(task.id)}
                    onPointerLeave={() => setHot(null)}
                    onFocus={() => setHot(task.id)}
                    onBlur={() => setHot(null)}
                  >
                    {small ? task.key : task.name}
                    <span className="sr-only">. {t("home.passed").replace("{names}", names(line))}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </>
  );
};
