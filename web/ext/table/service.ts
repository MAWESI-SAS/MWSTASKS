/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { API_BASE_URL, APIService, IssueService, ModuleService } from "../plane";
import type { TIssuePriorities } from "../plane";

export type TPropValue = string | number | boolean | string[] | null;

export type TTableRow = {
  id: string;
  sequence_id: number;
  name: string;
  state_id: string | null;
  priority: TIssuePriorities;
  start_date: string | null;
  target_date: string | null;
  parent_id: string | null;
  assignee_ids: string[];
  module_ids: string[];
  minutes: number;
  values: Record<string, TPropValue>;
};

export type TTableProperty = {
  id: string;
  name: string;
  type: "text" | "url" | "number" | "date" | "checkbox" | "select" | "multi_select" | "member";
  options: { id: string; name: string; color: string }[];
};

export type TTable = {
  rows: TTableRow[];
  truncated: boolean;
  /** `order`: lugar en el flujo del proyecto (el de Plane). */
  states: Record<string, { name: string; color: string; group: string; order: number }>;
  properties: TTableProperty[];
};

class TableService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async table(ws: string, projectId: string, params: { module?: string; closed?: "1"; search?: string }): Promise<TTable> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/projects/${projectId}/table/`, { params });
    return r?.data;
  }
}

export const tableService = new TableService();

/**
 * Responsables y listas de una tarea en este momento. La Tabla puede llevar rato abierta y Plane reemplaza la lista
 * entera: sumar sobre lo que se ve en pantalla borraría lo que otra persona agregó después.
 */
export const currentLinks = async (ws: string, projectId: string, issueId: string): Promise<Pick<TTableRow, "assignee_ids" | "module_ids">> => {
  const [issue] = await issueService.retrieveIssues(ws, projectId, [issueId]);
  if (!issue) throw new Error("La tarea ya no existe.");
  return { assignee_ids: issue.assignee_ids ?? [], module_ids: issue.module_ids ?? [] };
};

/** Cambios de la Tabla: por la API de Plane (historial, avisos y reglas igual que en el detalle). */
export const issueService = new IssueService();
/** Mover a otra lista: la API de Plane de listas de una tarea (agrega la nueva y saca las otras, con historial). */
export const moduleService = new ModuleService();
