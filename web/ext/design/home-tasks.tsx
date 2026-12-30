/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * "Tus tareas" en el Inicio: las que la persona tiene asignadas y siguen abiertas, por prioridad.
 */
import { Link } from "react-router";
import { useT } from "../i18n";
import { renderFormattedDate, renderFormattedPayloadDate } from "../plane";
import type { TMine } from "./home-service";
import { PriorityIcon } from "./plane";

type Props = { ws: string; me: string; tasks: TMine[]; total: number };

export const HomeTasks = ({ ws, me, tasks, total }: Props) => {
  const t = useT();
  const today = renderFormattedPayloadDate(new Date()) ?? "";
  return (
    <section className="mw-mine" data-mawesi="design-home-tasks">
      <header>
        <h2>
          {t("home.mine")} {total > tasks.length && <small>{t("home.open").replace("{n}", String(total))}</small>}
        </h2>
        {total > tasks.length && <Link to={`/${ws}/profile/${me}/assigned/`}>{t("home.all")}</Link>}
      </header>
      {tasks.length ? (
        <ol>
          {tasks.map(({ id, key, name, project, state, priority, target_date: due }) => (
            <li key={id}>
              <Link to={`/${ws}/browse/${key}/`}>
                <PriorityIcon priority={priority} className="size-4" />
                <span>
                  <b>{name}</b>
                  <small>
                    <span>{state}</span>
                    <span>{project}</span>
                    {due && <span data-late={due < today || undefined}>{t(due < today ? "home.late" : due === today ? "home.due_today" : "home.due").replace("{date}", renderFormattedDate(due) ?? due)}</span>}
                  </small>
                </span>
                <em>{key}</em>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p>{t("home.none")}</p>
      )}
    </section>
  );
};
