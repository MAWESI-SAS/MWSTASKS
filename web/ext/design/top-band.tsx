/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Banda superior del diseño nuevo. Usa las piezas de Plane (selector de workspace, buscador, avisos, ayuda, menú de la
 * persona) y pone a la vista lo de todos los días. El menú lateral completo sigue estando, detrás del primer botón.
 * Si Plane agrega algo a su barra (components/navigation/top-navigation-root.tsx), hay que traerlo acá.
 */
import { useEffect } from "react";
import { observer } from "mobx-react";
import { Link, useLocation, useParams } from "react-router";
import useSWR from "swr";
import { StarUsOnGitHubLink } from "../overrides/projects/star-us-link";
import { useT } from "../i18n";
import type { TKey } from "../i18n";
import { EUserPermissions, EUserPermissionsLevel, Tooltip, useIssueDetail, useProject, useTranslation, useUserPermissions } from "../plane";
import { AlarmClock, BookOpen, House, Inbox as Tray, Plus, RotateCcw, SquareKanban, Users } from "../ui/icons";
import { useWaitingCount } from "../waiting/use-waiting";
import { RunningTimer } from "../worklog/running-timer";
import { goBack } from "./mode";
import { ThemeButton } from "./theme-button";
import { HelpMenuRoot, InboxOutline, LeftSidePaneOutline, TopNavPowerK, UserMenuRoot, WorkspaceMenuRoot, useAppTheme, useCommandPalette, useWorkspaceNotifications } from "./plane";

const lastKey = (ws: string) => `mawesi_design_last_project:${ws}`;

/** El proyecto donde está la persona, o el último que abrió en este navegador. */
const useLastProject = (ws: string) => {
  const { projectId, workItem } = useParams();
  const { issue } = useIssueDetail();
  const { getPartialProjectById } = useProject();
  const issueId = workItem ? issue.getIssueIdByIdentifier(workItem) : undefined;
  const here = projectId ?? (issueId ? issue.getIssueById(issueId)?.project_id : undefined) ?? undefined;
  useEffect(() => {
    try {
      if (ws && here) window.localStorage.setItem(lastKey(ws), here);
    } catch {
      // modo privado: "Proyecto" abre la lista de proyectos
    }
  }, [ws, here]);
  let id = here;
  try {
    id ??= window.localStorage.getItem(lastKey(ws)) ?? undefined;
  } catch {
    // ídem
  }
  // Puede ser uno que ya no existe o al que la persona no entra más.
  return id && getPartialProjectById(id) ? id : undefined;
};

const Inbox = observer(function Inbox({ ws }: { ws: string }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { unreadNotificationsCount: count, getUnreadNotificationsCount } = useWorkspaceNotifications();
  // La misma clave que usa Plane: las dos pantallas comparten el pedido.
  useSWR(ws ? "WORKSPACE_UNREAD_NOTIFICATION_COUNT" : null, () => getUnreadNotificationsCount(ws));
  const pending = count.mention_unread_notifications_count || count.total_unread_notifications_count;
  return (
    <Tooltip tooltipContent={t("sidebar.inbox")}>
      <Link to={`/${ws}/notifications/`} aria-label={t("sidebar.inbox")} aria-current={pathname.includes("/notifications") ? "page" : undefined} className="mw-round">
        <InboxOutline className="size-4.5" />
        {pending > 0 && <span className="mw-dot" />}
      </Link>
    </Tooltip>
  );
});

const TopBand = observer(function TopBand() {
  const t = useT();
  const { t: tPlane } = useTranslation();
  const { workspaceSlug: ws = "", projectId, workItem } = useParams();
  const { pathname } = useLocation();
  const { sidebarCollapsed, toggleSidebar } = useAppTheme();
  const { toggleCreateIssueModal } = useCommandPalette();
  const { joinedProjectIds } = useProject();
  const { allowPermissions } = useUserPermissions();
  const last = useLastProject(ws);
  const works = allowPermissions([EUserPermissions.ADMIN, EUserPermissions.MEMBER], EUserPermissionsLevel.WORKSPACE);

  const waiting = useWaitingCount(ws, works);

  const links: Array<{ key: TKey; to: string; icon: typeof House; on: boolean; member?: boolean; count?: number }> = [
    { key: "design.home", to: `/${ws}/`, icon: House, on: pathname.replace(/\/$/, "") === `/${ws}` },
    { key: "nav.waiting", to: `/${ws}/mawesi/te-toca/`, icon: Tray, on: pathname.includes("/mawesi/te-toca"), member: true, count: waiting },
    { key: "design.project", to: last ? `/${ws}/projects/${last}/issues/` : `/${ws}/projects/`, icon: SquareKanban, on: !!projectId || !!workItem || pathname.endsWith("/projects/") },
    { key: "nav.hours", to: `/${ws}/mawesi/horas/`, icon: AlarmClock, on: pathname.includes("/mawesi/horas"), member: true },
    { key: "design.workload", to: `/${ws}/mawesi/carga/`, icon: Users, on: pathname.includes("/mawesi/carga"), member: true },
    { key: "nav.wiki", to: `/${ws}/mawesi/wiki/`, icon: BookOpen, on: pathname.includes("/mawesi/wiki"), member: true },
  ];
  // Las pantallas de configuración tienen su propio menú: ahí Plane no dibuja el lateral.
  const hasSidebar = !pathname.includes(`/${ws}/settings`) && !pathname.includes("/notifications");

  return (
    <header className="mawesi-topbar mw-band" data-mawesi="design-band">
      {hasSidebar && (
        <Tooltip tooltipContent={t("design.menu_hint")}>
          <button type="button" className="mw-round" aria-expanded={!sidebarCollapsed} aria-controls="main-sidebar" aria-label={t("design.menu")} onClick={() => toggleSidebar(!sidebarCollapsed)} data-mawesi="design-menu">
            <LeftSidePaneOutline className="size-4.5" />
          </button>
        </Tooltip>
      )}
      <div className="mw-ws">
        <WorkspaceMenuRoot variant="top-navigation" />
      </div>
      <nav className="mw-nav" aria-label={t("design.nav")}>
        {links
          .filter((l) => works || !l.member)
          .map(({ key, to, icon: Glyph, on, count = 0 }) => (
            <Link key={key} to={to} aria-current={on ? "page" : undefined}>
              <Glyph className="mw-nav-icon" aria-hidden="true" />
              {t(key)}
              {count > 0 && <span className="mw-count">{count > 99 ? "99+" : count}</span>}
            </Link>
          ))}
      </nav>
      <div className="mw-search">
        <TopNavPowerK />
      </div>
      <RunningTimer inBand />
      {works && joinedProjectIds.length > 0 && (
        <button type="button" className="mw-new" onClick={() => toggleCreateIssueModal(true)} aria-label={tPlane("sidebar.new_work_item")} data-mawesi="design-new">
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("design.new")}</span>
        </button>
      )}
      <div className="mw-tools">
        <ThemeButton />
        <Inbox ws={ws} />
        <HelpMenuRoot />
        <StarUsOnGitHubLink />
        <Tooltip tooltipContent={t("design.back_hint")}>
          <button type="button" className="mw-back" onClick={() => goBack()} aria-label={t("design.back_hint")} data-mawesi="design-back">
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{t("design.back")}</span>
          </button>
        </Tooltip>
        <UserMenuRoot />
      </div>
    </header>
  );
});

export default TopBand;
