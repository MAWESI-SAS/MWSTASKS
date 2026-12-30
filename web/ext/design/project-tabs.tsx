/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Las secciones de un proyecto como pestañas de la banda. Salen de la misma lista que arma Plane, más las propias.
 * "Listas" abre el árbol Carpeta > Lista del menú lateral, con sus mismos menús "⋯".
 */
import { useEffect, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { observer } from "mobx-react";
import { Link, useLocation } from "react-router";
import { useNavigationItems } from "@/components/navigation/use-navigation-items";
import { ModuleTree } from "../folders/module-tree";
import { useT } from "../i18n";
import { EUserPermissionsLevel, useProject, useTranslation, useUserPermissions } from "../plane";
import { useProjectItems } from "../projects/nav-items";
import { ChevronDown } from "../ui/icons";

type Props = { workspaceSlug: string; projectId: string };

const ProjectTabs = observer(function ProjectTabs({ workspaceSlug, projectId }: Props) {
  const t = useT();
  const { t: tPlane } = useTranslation();
  const { pathname } = useLocation();
  const { getPartialProjectById } = useProject();
  const { allowPermissions } = useUserPermissions();
  const project = getPartialProjectById(projectId);
  const items = useNavigationItems({ workspaceSlug, projectId, project, allowPermissions });
  const own = useProjectItems()(workspaceSlug, projectId).filter((i) => allowPermissions(i.access, EUserPermissionsLevel.PROJECT, workspaceSlug, projectId));
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  if (!project) return null;

  const tabs = [...items.map((i) => ({ ...i, name: tPlane(i.i18n_key) })), ...own].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  const on = (href: string) => pathname.startsWith(href);
  return (
    <nav className="mw-tabs" aria-label={t("design.sections")} data-mawesi="design-tabs">
      {tabs.map((tab) =>
        tab.key === "modules" ? (
          <Popover.Root key={tab.key} open={open} onOpenChange={setOpen}>
            <Popover.Trigger className="mw-tab" data-on={on(tab.href) || undefined} data-mawesi="design-lists">
              {t("design.lists")}
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner sideOffset={8} align="start" className="z-30">
                <Popover.Popup className="mw-lists" aria-label={t("design.lists")}>
                  <ModuleTree workspaceSlug={workspaceSlug} projectId={projectId} />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        ) : (
          <Link key={tab.key} to={`${tab.href}/`} className="mw-tab" aria-current={on(tab.href) ? "page" : undefined}>
            {tab.name}
          </Link>
        )
      )}
    </nav>
  );
});

export default ProjectTabs;
