/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { API_BASE_URL, APIService } from "../plane";

export type TLeg = { user_id: string; state: string; group: string; since: string; until: string; minutes: number };
export type TPerson = { name: string; avatar_url: string | null; is_ai: boolean };
export type TTrip = {
  segments: TLeg[];
  people: Record<string, TPerson>;
  /** Empleados AI que son miembros del proyecto. */
  agents: string[];
  day_minutes: number;
};

class TripService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async trip(ws: string, projectId: string, issueId: string): Promise<TTrip> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/projects/${projectId}/issues/${issueId}/trip/`);
    return r?.data;
  }
}

export const tripService = new TripService();
