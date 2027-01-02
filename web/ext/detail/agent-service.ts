/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import type { TPerson } from "../design/trip-service";
import { API_BASE_URL, APIService } from "../plane";
import type { TAgentStatus } from "./agent-line";

export type TAgentInfo = { status: TAgentStatus | null; people: Record<string, TPerson> };

class AgentService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async status(ws: string, projectId: string, issueId: string): Promise<TAgentInfo> {
    const r = await this.get(`/api/mawesi/workspaces/${ws}/projects/${projectId}/issues/${issueId}/agent/`);
    return r?.data;
  }
}

export const agentService = new AgentService();
