/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Textos que Plane escribió en inglés dentro del código, sin pasar por sus traducciones (pantallas de acceso e invitación), y los
 * nombres más cortos del detalle de la tarea. text-patches.ts envuelve cada uno con tPlane(). Si Plane cambia un texto y no está acá, se ve en inglés: no se rompe.
 */
import { PRODUCT_NAME } from "./brand/brand";
import { isSpanish, tNow } from "./i18n";

export { capital, pageLocale } from "./lib/page-locale";

const INVITATION_HELP = `Your workspace is where you'll create projects, collaborate on your work items, and organize different streams of work in your ${PRODUCT_NAME} account.`;

const ES: Record<string, string> = {
  "Work in all dimensions.": "Todo tu trabajo en un solo lugar.",
  [`Welcome back to ${PRODUCT_NAME}.`]: `Te damos la bienvenida a ${PRODUCT_NAME}.`,
  [`Create your ${PRODUCT_NAME} account.`]: `Crea tu cuenta de ${PRODUCT_NAME}.`,
  "Create an account to start managing work with your team.": "Crea una cuenta para empezar a trabajar con tu equipo.",
  "Log in to start managing work with your team.": "Inicia sesión para empezar a trabajar con tu equipo.",
  "Sign in": "Iniciar sesión",
  "Sign up": "Crear cuenta",
  "Sign in with Microsoft": "Iniciar sesión con Microsoft",
  "Sign up with Microsoft": "Crear cuenta con Microsoft",
  "Continue with Microsoft": "Continuar con Microsoft",
  "By signing in": "Al iniciar sesión",
  "By creating an account": "Al crear una cuenta",
  ", you understand and agree to \n our ": ", aceptas nuestros \n ",
  "Terms of Service": "Términos del servicio",
  " and ": " y la ",
  "Privacy Policy": "Política de privacidad",
  or: "o",
  // Invitaciones
  Guest: "Invitado",
  Member: "Miembro",
  Admin: "Administrador",
  "INVITATION NOT FOUND": "No encontramos la invitación",
  "You have been invited to ": "Te invitaron a ",
  "You are already a member of ": "Ya formas parte de ",
  "This invitation link is not active anymore.": "Este enlace de invitación ya no está activo.",
  [INVITATION_HELP]: `En un espacio de trabajo creas proyectos, colaboras en las tareas y organizas el trabajo de tu equipo en ${PRODUCT_NAME}.`,
  Accept: "Aceptar",
  Ignore: "Ignorar",
  "Sign in to continue": "Inicia sesión para continuar",
  "Continue to home": "Ir al inicio",
  "Star us on GitHub": "Dar una estrella a Plane en GitHub",
  "Join our community of active creators": "Unirse a la comunidad de Plane",
  "Or start from an empty project": "O empezar con un proyecto vacío",
  // Detalle de la tarea
  Activity: "Historial",
  "Add parent": "Agregar padre",
  "Add subtask": "Agregar subtarea",
  Relation: "Relación",
  Link: "Enlace",
  Attach: "Adjuntar",
  "Saving...": "Guardando…",
  Saved: "Guardado",
  Subscribe: "Seguir",
  Unsubscribe: "Dejar de seguir",
  // Búsqueda de Ctrl + K
  "Search results for": "Resultados de",
  "in workspace:": "en el espacio de trabajo:",
  "in project:": "en el proyecto:",
  // Secciones: migas de pan y gráfico de analíticas
  "Work Items": "Elementos de trabajo",
  Cycles: "Ciclos",
  Modules: "Módulos",
  Intake: "Entrada",
  Members: "Miembros",
  Pages: "Páginas",
  Views: "Vistas",
  Archives: "Archivados",
  // Actividad del perfil
  You: "Tú",
  Commented: "Comentó",
  // Encabezados de una lista, un ciclo y una vista, y el "+" de cada columna
  Display: "Mostrar",
  Analytics: "Análisis",
  "Add work item": "Agregar elemento de trabajo",
  "Toggle sidebar": "Mostrar u ocultar el panel",
  Layout: "Vista",
  "List layout": "Lista",
  "Gallery layout": "Galería",
  "Create work item": "Crear elemento de trabajo",
  "Add an existing work item": "Agregar un elemento que ya existe",
  // Al cerrar una tarea nueva sin guardar
  "Save this draft?": "¿Guardar este borrador?",
  "You can save this work item to Drafts so you can come back to it later.": "Puedes guardar esta tarea en Borradores y seguir después.",
  Discard: "Descartar",
  Cancel: "Cancelar",
  Saving: "Guardando",
  "Save to Drafts": "Guardar en Borradores",
  // Otros
  "Drop here to delete the work item.": "Suelta la tarea aquí para eliminarla.",
  "Add page": "Agregar página",
  Adding: "Agregando",
  "All work items": "Todos los elementos de trabajo",
  "All Epics": "Todas las épicas",
  Public: "Público",
  Private: "Privado",
  Archived: "Archivado",
  Name: "Nombre",
  "Date created": "Fecha de creación",
  "Date modified": "Fecha de modificación",
  "Owned by:": "De",
  "Oops! Something went wrong.": "No encontramos esta página",
  "Sorry, the page you are looking for cannot be found. It may have been removed, had its name changed, or is temporarily unavailable.":
    "Puede que la hayan eliminado, que haya cambiado de nombre o que no esté disponible por un momento.",
  "Go to Home": "Ir al inicio",
  "All projects": "Todos los proyectos",
  "3+ projects": "Más de 3 proyectos",
};

export const tPlane = <T,>(text: T): T => (typeof text === "string" && isSpanish() ? ((ES[text] ?? text) as T) : text);

/** El saludo del Inicio. En español, el nuestro; en los demás idiomas, las dos palabras de Plane. */
export const greetPlane = (t: (key: string) => string, part: "morning" | "afternoon" | "evening"): string => (isSpanish() ? tNow(`home.${part}`) : `${t("good")} ${t(part)}`);
