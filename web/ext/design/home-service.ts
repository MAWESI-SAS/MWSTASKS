/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { API_BASE_URL, APIService } from "../plane";
import type { TIssuePriorities } from "../plane";
import type { TPerson } from "./trip-service";

type TBrief = { id: string; key: string; name: string; group: string };
/** `path`: quién la tuvo cada día de `days`. null: todavía no existía o ya estaba cerrada. `yours`: pasó por quien mira. */
export type TMoved = TBrief & { yours: boolean; path: (string | null)[] };
export type TMine = TBrief & { project: string; state: string; priority: TIssuePriorities; target_date: string | null };
export type THome = {
  days: string[];
  moved: number;
  finished: number;
  tasks: TMoved[];
  /** Siguen a `tasks`, en el mismo orden: las que solo entran donde se ven menos días. */
  more: TMoved[];
  people: Record<string, TPerson>;
  mine: TMine[];
  mine_total: number;
};

class HomeService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async home(ws: string): Promise<THome> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/home/`);
    return r?.data;
  }
}

export const homeService = new HomeService();
