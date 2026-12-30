# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Inicio: qué tareas se movieron en los últimos días hábiles y quién las tuvo cada día.

"Tener" es lo mismo que en el recorrido de una tarea (trip.py): quien hizo lo último en ella, no su responsable. Muchas
tareas no tienen responsable.
"""
import datetime as dt
from typing import Iterable, NamedTuple, Optional
from zoneinfo import ZoneInfo

from plane_mawesi.sla import Calendar
from plane_mawesi.trip import Event

DAYS = 7
MAX_TASKS = 9  # más líneas no se distinguen


class Moved(NamedTuple):
    """Lo que pasó con una tarea en esos días."""
    people: set
    last: dt.datetime


def last_days(today: dt.date, cal: Calendar, n: int = DAYS) -> list:
    """Hoy (aunque no sea hábil) y los días hábiles anteriores, en orden."""
    days, day = [today], today
    while len(days) < n:
        day -= dt.timedelta(days=1)
        if cal.is_workday(day):
            days.append(day)
    return days[::-1]


def _day_end(day: dt.date, cal: Calendar) -> dt.datetime:
    return dt.datetime.combine(day + dt.timedelta(days=1), dt.time(0), ZoneInfo(cal.tz))


def start_of(days: list, cal: Calendar) -> dt.datetime:
    return dt.datetime.combine(days[0], dt.time(0), ZoneInfo(cal.tz))


def moved(events: Iterable[tuple]) -> dict:
    """{issue_id: Moved} a partir de (issue_id, cuándo, quién)."""
    out = {}
    for issue_id, at, user_id in events:
        seen = out.get(issue_id)
        out[issue_id] = Moved((seen.people if seen else set()) | {str(user_id)}, max(at, seen.last) if seen else at)
    return out


def pick(tasks: dict, user_id: str, open_ids: set, n: int = MAX_TASKS) -> list:
    """Las que se dibujan: primero las de esta persona, después las que cambiaron de manos, las abiertas y las recientes."""
    def rank(issue_id):
        m = tasks[issue_id]
        return user_id in m.people, len(m.people) > 1, issue_id in open_ids, m.last
    return sorted(tasks, key=rank, reverse=True)[:n]


def path(events: Iterable[Event], days: list, cal: Calendar, end: Optional[dt.datetime] = None) -> list:
    """Quién la tenía al terminar cada día; None antes de que exista y después del día en que se cerró (`end`). Lo que
    pasó un fin de semana o festivo se ve en el día hábil siguiente."""
    events = sorted(events, key=lambda e: e.at)
    out, closed = [], False
    for day in days:
        until = _day_end(day, cal)
        before = [e for e in events if e.at < until]
        out.append(None if closed or not before else before[-1].user_id)
        closed = closed or (end is not None and end < until)
    return out
