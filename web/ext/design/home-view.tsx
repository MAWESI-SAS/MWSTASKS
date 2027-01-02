/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El Inicio del diseño nuevo: saludo y mapa en la banda, y "Tus tareas". Los recientes, enlaces y notas son los de Plane
 * (overrides/home/root.tsx). Sin permiso o sin respuesta queda el saludo, y abajo lo de Plane.
 */
import { observer } from "mobx-react";
import { Link, useParams } from "react-router";
import useSWR from "swr";
import { useT } from "../i18n";
import { capital } from "../lib/page-locale";
import { useTranslation, useUser } from "../plane";
import { HomeMap } from "./home-map";
import { homeService } from "./home-service";
import { HomeTasks } from "./home-tasks";
import { useWorkspaceNotifications } from "./plane";

const greeting = (hour: number) => (hour < 12 ? "home.morning" : hour < 19 ? "home.afternoon" : "home.evening");

const Home = observer(function Home() {
  const t = useT();
  const { currentLocale } = useTranslation();
  const { workspaceSlug: ws = "" } = useParams();
  const { data: user } = useUser();
  const { unreadNotificationsCount: unread } = useWorkspaceNotifications(); // lo pide la banda
  const { data: home, error } = useSWR(ws ? ["mawesi-home", ws] : null, () => homeService.home(ws), {
    shouldRetryOnError: false, // un invitado recibe 403
    refreshInterval: 120_000,
  });
  if (!user) return null;

  const now = new Date();
  const date = now.toLocaleDateString(currentLocale, { weekday: "long", day: "numeric", month: "long" });
  const mentions = unread.mention_unread_notifications_count;
  return (
    <>
      <section className="mawesi-topbar mw-hero" data-mawesi="design-home">
        <header>
          <div>
            <h1>
              {t(greeting(now.getHours()))}, {user.first_name || user.display_name}
            </h1>
            <p>
              {capital(date)}.{" "}
              {home && (home.moved ? t("home.moved").replace("{d}", String(home.days.length)).replace("{n}", String(home.moved)).replace("{m}", String(home.finished)) : t("home.still").replace("{d}", String(home.days.length)))}
            </p>
          </div>
          {mentions > 0 && (
            <Link to={`/${ws}/notifications/`} className="mw-pill">
              {t("home.mentions").replace("{n}", String(mentions))}
            </Link>
          )}
        </header>
        {!home && !error && <div className="mw-map-wait" />}
        {home && home.tasks.length > 0 && <HomeMap ws={ws} me={user.id} home={home} />}
      </section>
      {home && <HomeTasks ws={ws} me={user.id} tasks={home.mine} total={home.mine_total} />}
    </>
  );
});

export default Home;
