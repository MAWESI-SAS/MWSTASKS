/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Qué dice la franja de la tarea según en qué está el empleado AI. El estado lo calcula el servidor
 * (backend/plane_mawesi/agent_status.py).
 */
export type TAgentStatus = {
  state: "idle" | "working" | "waiting" | "delivered";
  agent: string;
  since: string;
  /** Lo último que hizo el empleado AI. */
  last_at: string | null;
  /** A quiénes espera. Vacío: a cualquiera del proyecto. */
  people: string[];
  /** Espera una respuesta; si no, que aprueben o devuelvan. */
  asked: boolean;
  /** Sin empezar porque una persona la devolvió. */
  returned: boolean;
};

/** Las claves de i18n de la etiqueta y la frase, si espera a quien mira, y la fecha que se muestra. */
export const lineOf = (s: TAgentStatus, me: string | undefined) => {
  if (s.state === "idle")
    return s.returned
      ? ({ label: "agent.idle", text: "agent.returned_text", mine: false, at: s.since } as const)
      : ({ label: "agent.idle", text: "agent.idle_text", mine: false, at: null } as const);
  if (s.state === "working") return { label: "agent.working", text: "agent.working_text", mine: false, at: s.last_at } as const;
  if (s.state === "delivered") return { label: "agent.delivered", text: "agent.delivered_text", mine: false, at: s.since } as const;
  if (me && s.people.includes(me)) return { label: "agent.waiting_me", text: s.asked ? "agent.ask_me" : "agent.review_me", mine: true, at: s.since } as const;
  const text = s.asked ? "agent.ask_people" : s.people.length ? "agent.review_people" : "agent.review_anyone";
  return { label: "agent.waiting", text, mine: false, at: s.since } as const;
};
