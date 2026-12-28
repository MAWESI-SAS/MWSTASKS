/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Propiedades de la tarjeta (tablero y lista) de Plane + chips de horas, SLA y dependencias al final, en la misma fila, y la
 * marca de color de la tarjeta (board/card-style.tsx).
 * El contenedor de Plane queda con `contents` para que sus chips y el nuestro compartan el mismo flex.
 * Como Linear: solo se dibujan las propiedades con valor (Plane pinta un botón vacío por cada una) y, dentro de una
 * lista o un ciclo, no se repite esa misma lista o ciclo en cada tarjeta. El estado solo se oculta cuando el tablero
 * o la lista ya están agrupados por estado (la columna o el grupo lo dicen).
 * En la lista, Plane muestra en una línea las propiedades que entran (`overflowBudgetPx`) y pliega el resto en "+N":
 * se le descuenta el ancho de nuestros chips.
 */
import { useCallback, useState } from "react";
import { observer } from "mobx-react";
import { IssueProperties as Upstream } from "@upstream/components/issues/issue-layouts/properties/all-properties";
import type { IIssueProperties } from "@upstream/components/issues/issue-layouts/properties/all-properties";
import { useParams } from "react-router";
import { useIssueStoreType, useIssues } from "../../plane";
import { CardStyle } from "../../board/card-style";
import { DependencyChip } from "../../dependencies/dependency-chip";
import { SlaChip } from "../../sla/sla-chip";
import { HoursChip } from "../../worklog/hours-chip";

export * from "@upstream/components/issues/issue-layouts/properties/all-properties";

type Props = IIssueProperties["displayProperties"];
/** Separación entre chips (`gap-2`). */
const GAP = 8;

function filledProperties(
  displayProperties: NonNullable<Props>,
  issue: IIssueProperties["issue"],
  route: { moduleId?: string; cycleId?: string; groupedByState: boolean }
): NonNullable<Props> {
  return {
    ...displayProperties,
    state: !!displayProperties.state && !route.groupedByState,
    priority: !!displayProperties.priority && !!issue.priority && issue.priority !== "none",
    // Plane une las dos fechas en un rango solo cuando existen ambas: cada una se puede apagar por separado.
    start_date: !!displayProperties.start_date && !!issue.start_date,
    due_date: !!displayProperties.due_date && !!issue.target_date,
    assignee: !!displayProperties.assignee && !!issue.assignee_ids?.length,
    labels: !!displayProperties.labels && !!issue.label_ids?.length,
    estimate: !!displayProperties.estimate && !!issue.estimate_point,
    modules: !!displayProperties.modules && !!issue.module_ids?.length && !route.moduleId,
    cycle: !!displayProperties.cycle && !!issue.cycle_id && !route.cycleId,
  };
}

export const IssueProperties = observer(function IssueProperties(props: IIssueProperties) {
  const { moduleId, cycleId } = useParams();
  const { issuesFilter } = useIssues(useIssueStoreType());
  const [chipsWidth, setChipsWidth] = useState(0);
  const measureChips = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new ResizeObserver(() => setChipsWidth(el.offsetWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const groupedByState = issuesFilter?.issueFilters?.displayFilters?.group_by === "state";
  // Mismo corte que Plane: sin propiedades visibles no dibuja nada (y no debe quedar un div vacío).
  if (!props.displayProperties || !props.issue.project_id || props.isEpic) return <Upstream {...props} />;
  const displayProperties = filledProperties(props.displayProperties, props.issue, { moduleId, cycleId, groupedByState });
  const inList = props.overflowBudgetPx !== undefined;
  const budget = props.overflowBudgetPx && Math.max(0, props.overflowBudgetPx - (chipsWidth ? chipsWidth + GAP : 0));
  return (
    <div className={props.className}>
      <Upstream {...props} displayProperties={displayProperties} overflowBudgetPx={budget} className="contents" />
      <div ref={inList ? measureChips : undefined} className={inList ? "flex shrink-0 items-center gap-2 empty:hidden" : "contents"}>
        <HoursChip projectId={props.issue.project_id} issueId={props.issue.id} stateId={props.issue.state_id} />
        <SlaChip projectId={props.issue.project_id} issueId={props.issue.id} version={`${props.issue.state_id}|${props.issue.priority}`} />
        <DependencyChip
          projectId={props.issue.project_id}
          issueId={props.issue.id}
          version={`${props.issue.state_id}|${props.issue.start_date}|${props.issue.target_date}`}
        />
      </div>
      <CardStyle projectId={props.issue.project_id} issue={props.issue} />
    </div>
  );
});
