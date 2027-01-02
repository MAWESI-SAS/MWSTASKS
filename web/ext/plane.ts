/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * ÚNICO punto de entrada a piezas de Plane desde ext/. Si Plane mueve o renombra algo, se ajusta solo acá (y en
 * plane-ui.tsx: botones, campos y globos con la forma que usa ext/).
 */
import * as PlaneI18n from "@plane/i18n";

export { Button, IconButton, Input, TOAST_TYPE, TextArea, Tooltip } from "./plane-ui";
export { dismissToast, setToast } from "@plane/blocks/toast";
export { Breadcrumbs } from "@plane/blocks/breadcrumb";
export { Header } from "@plane/blocks/layout";
export { Icon } from "@makeplane/propel/components/icon";
export { AttachOutline, ChatOutline } from "@makeplane/propel/icons";
export { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
// Librería de diálogos sobre la que Plane arma los suyos (misma versión que Plane).
export { Dialog } from "@base-ui/react/dialog";
export { useTranslation } from "@plane/i18n";
/** La instancia de idioma de Plane, para usarla fuera de React. Su paquete no la exporta: la agrega text-patches.ts. */
export const i18nInstance = (PlaneI18n as unknown as { i18nInstance: { language?: string; on: (event: "languageChanged", fn: (language: string) => void) => void } }).i18nInstance;
export {
  API_BASE_URL,
  EUserPermissions,
  EUserPermissionsLevel,
  GROUPED_PROJECT_SETTINGS,
  GROUPED_WORKSPACE_SETTINGS,
  PROJECT_SETTINGS_CATEGORY,
  PROJECT_SETTINGS_FLAT_MAP,
  REVERSE_RELATIONS,
  WORKSPACE_SETTINGS_ACCESS,
  WORKSPACE_SETTINGS_CATEGORY,
  WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
} from "@plane/constants";
export { EUserProjectRoles, EUserWorkspaceRoles } from "@plane/types";
export type { TIssuePriorities, TLogoProps, TOAuthConfigs, TProjectSettingsItem, TWorkspaceSettingsItem } from "@plane/types";
// Logo original de Plane (fuera de ext/ ese import llega a projects/logo.tsx: ver vite.ext.config.ts).
export { Logo as PlaneLogo } from "@plane/blocks/emoji-icon-picker";
export { APIService } from "@/services/api.service";
export { useSearchParams } from "next/navigation";
export { useUser, useUserPermissions, useUserProfile } from "@/hooks/store/user";
export { useMember } from "@/hooks/store/use-member";
export { useIssueDetail } from "@/hooks/store/use-issue-detail";
export { useIssues } from "@/hooks/store/use-issues";
export { useProjectState } from "@/hooks/store/use-project-state";
export { useLabel } from "@/hooks/store/use-label";
export { useIssueStoreType } from "@/hooks/use-issue-layout-store";
export { ButtonAvatars } from "@/components/dropdowns/member/avatar";
export { MemberSelect } from "@/components/dropdowns/member/member-select";
export { StateSelect } from "@/components/dropdowns/state/state-select";
export { PrioritySelect } from "@/components/dropdowns/priority/priority-select";
export { DateSelect } from "@plane/blocks/property-select";
export { IssueService } from "@/services/issue/issue.service";
export { IssueCommentService } from "@/services/issue/issue_comment.service";
export { ModuleService } from "@/services/module.service";
export { calculateTimeAgo, getDate, getFileURL, renderFormattedPayloadDate } from "@plane/utils";
export { useLocalStorage } from "@plane/hooks";
export { IssueActivityBlockComponent } from "@/components/issues/issue-detail/issue-activity/activity/actions";
export { useProject } from "@/hooks/store/use-project";
export { useModule } from "@/hooks/store/use-module";
export { SidebarNavItem } from "@/components/sidebar/sidebar-navigation";
// Envuelto (diseño nuevo): se toma directo de overrides/, como PageHead.
export { AppHeader } from "./overrides/core/app-header";
export { ContentWrapper } from "@/components/core/content-wrapper";
// PageHead propio (marca): desde ext/ el plugin NO reemplaza módulos, así que se toma directo de overrides/.
export { PageHead } from "./overrides/core/page-title";
// Envuelto (oculta la miga "Modules"): ext/ usa el original por @upstream/; con "@/" el resolvedor guarda
// la resolución sin envoltorio y Plane deja de recibir el reemplazo (ver FORK.md).
export { BreadcrumbLink } from "@upstream/components/common/breadcrumb-link";
export { SettingsContentWrapper } from "@/components/settings/content-wrapper";
export { SettingsPageHeader } from "@/components/settings/page-header";
export { PROJECT_SETTINGS_ICONS } from "@/components/settings/project/sidebar/item-icon";
export { WORKSPACE_SETTINGS_ICONS } from "@/components/settings/workspace/sidebar/item-icon";
export { SidebarPropertyListItem } from "@/components/common/layout/sidebar/property-list-item";
import webPackageJson from "package.json";
/** Versión de Plane sobre la que corre MWSTASKS (para la atribución AGPL). */
export const PLANE_VERSION: string = webPackageJson.version;
// Analytics → "Created vs Resolved" (overrides/analytics/created-vs-resolved.tsx)
export { AreaChart } from "@plane/blocks/charts/area-chart";
export { EmptyStateCompact } from "@plane/blocks/empty-state";
export { renderFormattedDate } from "@plane/utils";
export type { IChartResponse, TChartData } from "@plane/types";
export { useAnalytics } from "@/hooks/store/use-analytics";
export { AnalyticsService } from "@/services/analytics.service";
export { default as AnalyticsSectionWrapper } from "@/components/analytics/analytics-section-wrapper";
export { ChartLoader } from "@/components/analytics/loaders";
