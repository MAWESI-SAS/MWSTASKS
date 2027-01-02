/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { API_BASE_URL, APIService } from "../plane";
import type { TFile } from "../detail/attachments";
import type { TPerson } from "../design/trip-service";
import type { TGroup } from "./logic";

export type TState = { id: string; name: string };
export type TItem = {
  group: TGroup;
  /** De hace más de 30 días: va aparte y no cuenta. */
  old: boolean;
  id: string;
  key: string;
  name: string;
  project_id: string;
  project: string;
  state_id: string | null;
  state: string;
  target_date: string | null;
  assignee_ids: string[];
  /** Lo último que se dijo: la pregunta, el trabajo entregado o, en una vencida, el último comentario. */
  comment: { id: string; actor: string | null; created_at: string } | null;
  /** A qué estado pasa con cada acción. null: el proyecto no tiene ese estado. */
  approve: TState | null;
  send_back: TState | null;
};
export type TAttached = TFile & { id: string; asset_url: string; created_at: string; size: number };
export type TCounts = { mine: number; free: number };
export type TWaiting = { counts: TCounts; items: TItem[]; people: Record<string, TPerson> };

class WaitingService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async list(ws: string): Promise<TWaiting> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/waiting/`);
    return r?.data;
  }

  async counts(ws: string): Promise<TCounts> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/waiting/`, { params: { only: "counts" } });
    return r?.data?.counts;
  }

  /** El comentario entero lo da Plane, con sus permisos. */
  async comment(ws: string, item: TItem, id: string): Promise<string> {
    const r = await this.get(`/api/workspaces/${ws}/projects/${item.project_id}/issues/${item.id}/comments/${id}/`);
    return r?.data?.comment_html ?? "";
  }

  /** Los archivos de la tarea, lo más nuevo primero. También los da Plane, con sus permisos. */
  async files(ws: string, item: TItem): Promise<TAttached[]> {
    const r = await this.get(`/api/assets/v2/workspaces/${ws}/projects/${item.project_id}/issues/${item.id}/attachments/`);
    return ((r?.data ?? []) as TAttached[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
}

export const waitingService = new WaitingService();
