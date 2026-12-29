/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Columna de datos de una tarea: la misma en la página, en la vista rápida y en el celular. Orden: plazo del SLA (si
 * tiene), campos, horas, repetición (si se repite), tiempo por estado, código y, al final, las secciones de Plane.
 * Las acciones que se usan pocas veces (repetir, subtareas de una plantilla) van en el menú "⋯" de arriba.
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { CodePanel } from "../code/code-panel";
import { useT } from "../i18n";
import { Icon, IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from "../plane";
import { PropertiesPanel } from "../properties/properties-panel";
import { RecurrenceEditor, RecurrencePanel, useRecurrence } from "../recurrence/recurrence-panel";
import { SlaDeadline, StateTimes } from "../sla/sla-panel";
import { ApplyTemplateDialog } from "../templates/apply-dialog";
import { useTemplates } from "../templates/service";
import { LayoutTemplate, MoreHorizontal, Repeat } from "../ui/icons";
import type { IconType } from "../ui/icons";
import { WorklogPanel } from "../worklog/worklog-panel";

type TAction = { key: string; label: string; icon: IconType; onClick: () => void };

function DetailMenu({ actions }: { actions: TAction[] }) {
  const t = useT();
  return (
    <Menu>
      <MenuTrigger render={<IconButton variant="ghost" size="lg" icon={MoreHorizontal} aria-label={t("detail.more")} data-mawesi="detail-menu" />} />
      <MenuContent side="bottom" align="end">
        {actions.map((a) => (
          <MenuItem key={a.key} label={a.label} icon={<Icon icon={a.icon} />} onClick={a.onClick} data-mawesi={a.key} />
        ))}
      </MenuContent>
    </Menu>
  );
}

type Props = { workspaceSlug: string; projectId: string; issueId: string; disabled?: boolean; /** Las secciones de Plane. */ children: ReactNode };

export const DetailPanels = observer(function DetailPanels({ workspaceSlug, projectId, issueId, disabled = false, children }: Props) {
  const t = useT();
  const ids = { workspaceSlug, projectId, issueId };
  // Las ventanas viven acá y no en el menú: el menú se desmonta al elegir una acción.
  const [dialog, setDialog] = useState<"repeat" | "template" | null>(null);
  const { data: recurrence, isLoading } = useRecurrence(workspaceSlug, projectId, issueId);
  const { data: templates } = useTemplates(workspaceSlug, projectId, !disabled);

  const actions: TAction[] = [];
  if (!disabled && !isLoading && !recurrence)
    actions.push({ key: "recurrence-set", label: t("rec.set"), icon: Repeat, onClick: () => setDialog("repeat") });
  if (!disabled && templates?.some((x) => x.subtasks.length > 0))
    actions.push({ key: "template-subtasks", label: t("tpl.add_subtasks"), icon: LayoutTemplate, onClick: () => setDialog("template") });

  return (
    <div className="@container">
      <div className="flex flex-col divide-y divide-subtle *:py-5 *:first:pt-0" data-mawesi="detail-panels">
        <SlaDeadline {...ids} />
        <PropertiesPanel key={`fields-${issueId}`} {...ids} disabled={disabled} action={actions.length > 0 && <DetailMenu actions={actions} />} />
        <WorklogPanel key={`hours-${issueId}`} {...ids} disabled={disabled} />
        <RecurrencePanel {...ids} disabled={disabled} />
        <StateTimes {...ids} />
        <CodePanel {...ids} />
        {children}
      </div>
      <RecurrenceEditor {...ids} isOpen={dialog === "repeat"} onClose={() => setDialog(null)} />
      <ApplyTemplateDialog
        target={dialog === "template" ? { kind: "existing", issueId } : null}
        onClose={() => setDialog(null)}
        workspaceSlug={workspaceSlug}
        projectId={projectId}
      />
    </div>
  );
});
