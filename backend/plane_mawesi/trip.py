# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Recorrido de una tarea: por quiénes pasó, en orden y cuánto tiempo.

Una tarea puede no tener responsable, así que no alcanza con los cambios de responsable. Un tramo empieza cuando alguien
crea la tarea, la recibe, le cambia el estado o le registra horas, y termina cuando lo hace otra persona. Un comentario no
cuenta: opinar no es tener la tarea.
"""
import datetime as dt
from collections import defaultdict
from typing import Iterable, NamedTuple, Optional

from plane_mawesi.sla import Calendar

# Menos que esto es una misma acción que escribió varias filas (p. ej. asignar a dos personas a la vez).
MIN_SECONDS = 60


class Event(NamedTuple):
    at: dt.datetime
    user_id: str
    state: Optional[str] = None  # el estado al que pasó la tarea, si el evento es un cambio de estado


def by_issue(rows: Iterable[tuple]) -> dict:
    """{issue_id: [resto de la fila]}, en el orden en que llegan."""
    out = defaultdict(list)
    for issue_id, *rest in rows:
        out[issue_id].append(rest)
    return out


def trip(events: Iterable[Event], *, first_state: str, end: dt.datetime, cal: Calendar) -> list:
    """Tramos [{user_id, state, since, until, minutes}] en orden. `state` es el último estado que tuvo en ese tramo y
    `minutes`, los minutos hábiles. `end`: ahora, o cuándo se terminó la tarea."""
    runs, state = [], first_state
    for e in sorted(events, key=lambda e: e.at):
        state = e.state or state
        if runs and runs[-1]["user_id"] == e.user_id:
            runs[-1]["state"] = state
            continue
        # El primero se queda siempre: es quien creó la tarea.
        if len(runs) > 1 and (e.at - runs[-1]["since"]).total_seconds() < MIN_SECONDS:
            runs.pop()
            if runs[-1]["user_id"] == e.user_id:
                runs[-1]["state"] = state
                continue
        runs.append({"user_id": e.user_id, "state": state, "since": e.at})
    for run, following in zip(runs, [*runs[1:], None]):
        run["until"] = following["since"] if following else max(end, run["since"])
        run["minutes"] = cal.minutes_between(run["since"], run["until"])
    return runs
