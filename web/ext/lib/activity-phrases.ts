/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El historial de la tarea, la actividad del perfil y los avisos: Plane arma esas frases en inglés dentro del código, en unos 20
 * archivos. Acá están en español, pedazo por pedazo. Lo que no está en la lista queda como vino, así que nada se pierde.
 */
const PHRASES: Record<string, string> = {
  // Lo que une la frase con la tarea
  to: "en",
  for: "en",
  of: "de",
  from: "de",
  "this work item": "esta tarea",
  "a work item": "una tarea",
  link: "un enlace",
  // La tarea entera
  created: "creó",
  deleted: "eliminó",
  restored: "restauró",
  archived: "archivó",
  converted: "convirtió",
  "to an epic": "en una épica",
  "to a work item": "en una tarea",
  "created the work item.": "creó la tarea.",
  "created the work item via": "creó la tarea desde",
  "deleted a work item.": "eliminó una tarea.",
  "restored the work item": "restauró la tarea",
  "archived the work item": "archivó la tarea",
  "set the name to": "cambió el nombre a",
  "set the title to": "cambió el nombre a",
  "updated the description": "cambió la descripción",
  // Estado, personas, prioridad, fechas, etiquetas, padre y estimación
  "set the state to": "cambió el estado a",
  "added a new assignee": "asignó a",
  "removed the assignee": "quitó a",
  "set the priority to": "cambió la prioridad a",
  "set the start date to": "cambió la fecha de inicio al",
  "removed the start date": "quitó la fecha de inicio",
  "set the due date to": "cambió la fecha límite al",
  "removed the due date": "quitó la fecha límite",
  "added a new label": "agregó la etiqueta",
  "removed the label": "quitó la etiqueta",
  "set the parent to": "cambió la tarea padre a",
  "removed the parent": "quitó la tarea padre",
  "set the estimate point to": "cambió la estimación a",
  "removed the estimate point": "quitó la estimación ",
  // Enlaces y archivos
  added: "agregó",
  "added this": "agregó",
  "updated the": "cambió",
  removed: "quitó",
  "removed this": "quitó",
  "uploaded a new attachment": "adjuntó un archivo",
  "removed an attachment": "quitó un archivo",
  // Ciclos y módulos
  "added this work item to the cycle": "agregó esta tarea al ciclo",
  "set the cycle to": "cambió el ciclo a",
  "removed the work item from the cycle": "quitó la tarea del ciclo",
  "to the cycle": "al ciclo",
  "from the cycle": "del ciclo",
  "added this work item to the module": "agregó esta tarea al módulo",
  "set the module to": "cambió el módulo a",
  "removed the work item from the module": "quitó la tarea del módulo",
  "to the module": "al módulo",
  "from the module": "del módulo",
  // Relaciones
  "marked this work item is blocking work item": "marcó que esta tarea bloquea a",
  "removed the blocking work item": "quitó el bloqueo a",
  "marked this work item is being blocked by": "marcó que esta tarea está bloqueada por",
  "removed this work item being blocked by work item": "quitó el bloqueo de",
  "marked this work item as duplicate of": "marcó esta tarea como duplicada de",
  "removed this work item as a duplicate of": "quitó que esta tarea es duplicada de",
  "marked that this work item relates to": "relacionó esta tarea con",
  "removed the relation from": "quitó la relación con",
  marked: "marcó que",
  "marked that": "relacionó",
  "relates to": "con",
  "is blocking work item": "bloquea a",
  "is being blocked by": "está bloqueada por",
  "being blocked by work item": "de las bloqueadas por",
  "as duplicate of": "es duplicada de",
  "as a duplicate of": "como duplicada de",
  // Entrada
  "declined work item": "rechazó la tarea",
  "snoozed work item": "pospuso la tarea",
  "accepted work item": "aceptó la tarea",
  "declined this work item from intake.": "rechazó esta tarea en la entrada.",
  "snoozed this work item.": "pospuso esta tarea.",
  "accepted this work item from intake.": "aceptó esta tarea en la entrada.",
  "declined this work item from intake by marking a duplicate work item.": "rechazó esta tarea en la entrada porque es duplicada.",
  "from intake by marking a duplicate work item.": "en la entrada porque es duplicada.",
  "updated intake work item status.": "cambió el estado de la tarea en la entrada.",
  // Avisos
  commented: "comentó",
  "added assignee": "asignó a",
  "removed assignee": "quitó a",
  "set start date": "cambió la fecha de inicio al",
  "set due date": "cambió la fecha límite al",
  "added label": "agregó la etiqueta",
  "removed label": "quitó la etiqueta",
  "added parent": "cambió la tarea padre a",
  "removed parent": "quitó la tarea padre",
  "marked that this work item is a duplicate of": "marcó que esta tarea es duplicada",
  "marked that this work item is not a duplicate": "marcó que esta tarea no es duplicada",
  "marked that this work item is related to": "relacionó esta tarea con otra",
};

const PRIORITIES: Record<string, string> = { urgent: "Urgente", high: "Alta", medium: "Media", low: "Baja", none: "Ninguna" };

/** Un pedazo de frase, con los espacios de los bordes donde estaban. */
export const phrase = (text: string): string => {
  const key = text.trim();
  return Object.hasOwn(PHRASES, key) ? text.replace(key, () => PHRASES[key]) : text;
};

export const priority = (value: string): string => (Object.hasOwn(PRIORITIES, value.toLowerCase()) ? PRIORITIES[value.toLowerCase()] : value);

// Para lo demás, el aviso junta el verbo y el campo: "updated state", "created link".
const VERBS: Record<string, string> = { created: "agregó", updated: "cambió", deleted: "quitó" };
const FIELDS: Record<string, string> = {
  state: "el estado",
  name: "el nombre",
  description: "la descripción",
  priority: "la prioridad",
  link: "un enlace",
  attachment: "un archivo",
  cycles: "el ciclo",
  modules: "el módulo",
  "estimate point": "la estimación",
  "estimate points": "la estimación",
  "estimate categories": "la estimación",
  "estimate time": "la estimación",
  blocking: "las tareas que bloquea",
  "blocked by": "las tareas que la bloquean",
};

/** Lo que hizo la persona, en un aviso. */
export const notice = (text: string): string => {
  const [verb, ...field] = text.trim().split(" ");
  const what = field.join(" ");
  return Object.hasOwn(VERBS, verb) && Object.hasOwn(FIELDS, what) ? `${VERBS[verb]} ${FIELDS[what]}` : phrase(text);
};
