# Plane MAWESI — registro de contactos con Plane

Este repo **no es un fork**: se monta sobre Plane CE oficial (versión en `UPSTREAM_VERSION`).
Diseño completo: ver la sección "Cómo funciona" del README.

Regla: todo punto donde nuestro código depende de un archivo concreto de Plane va en esta tabla.
Meta: la menor cantidad posible. Cada uno tiene un guardia que **falla el build** si Plane lo cambia.

## Archivos de Plane editados

| # | Archivo | Cambio | Guardia |
|---|---|---|---|
| E1 | `apps/web/app/routes/extended.ts` | `extendedRoutes` re-exporta `ext/routes` (1 línea). React Router carga `routes.ts` sin plugins de Vite, así que no hay otra forma. | `web/patches/extended-routes.sh`: el ancla debe aparecer exactamente 1 vez |

## Módulos de Plane envueltos (sin editarlos)

Tabla viva: `web/ext/replacements.ts`. Guardias en `web/vite.ext.config.ts`:
- Cada clave debe resolver a exactamente 1 archivo en la raíz de `apps/web`.
- Cada clave debe ser importada por la compilación del cliente.
- `tsc -p tsconfig.ext.json` comprueba que los props de los envoltorios sigan siendo compatibles.
- Si `ext/` (p. ej. `ext/plane.ts`) necesita un módulo envuelto, lo importa con `@upstream/…`, nunca con `@/…`: el resolvedor guarda la primera resolución de esa ruta y, si la hace `ext/` (que recibe el original), Plane tampoco recibe el envoltorio. Lo detecta la guardia "Plane ya no importa".

| Clave | Envoltorio |
|---|---|
| `components/issues/peek-overview/properties` | `overrides/issues/peek-overview-properties.tsx`: vista rápida y celular. La misma columna que la página (`detail/detail-panels.tsx`): plazo del SLA, campos, horas, repetición, tiempo por estado, código y, al final, las secciones de Plane (`issue-detail/sidebar-sections`) |
| `components/issues/issue-detail/sidebar` | `overrides/issues/issue-detail-sidebar.tsx`: la misma columna, con un solo desplazamiento. No dibuja el archivo de Plane (es solo el marco con desplazamiento de `sidebar-sections`): toma las secciones directo. Si Plane le agrega algo a ese marco, hay que traerlo |
| `components/issues/issue-type-switcher` | `overrides/issues/issue-type-switcher.tsx`: al lado del código de la tarea, los enlaces "4 adjuntos" y "3 comentarios" (`detail/detail-links.tsx`), que llevan a la sección de esa misma tarea |
| `components/issues/attachment/attachment-list-item` | `overrides/issues/attachment-list-item.tsx`: imágenes en miniatura (`detail/attachment-tile.tsx`), que se abren en grande sin salir de la tarea; lo demás, y la imagen que no se puede dibujar, como lo muestra Plane. Es el archivo original (`loading="lazy"`): Plane no guarda versiones chicas |
| `components/issues/issue-detail-widgets/attachments/root` | `overrides/issues/attachments-collapsible.tsx`: un bloque con nombre adonde llega el enlace |
| `components/issues/issue-detail/issue-activity/activity/activity-list` | `overrides/issues/activity-list.tsx`: pinta `field="worklog"`; el resto lo pinta Plane (que devuelve `null` para campos desconocidos) |
| `components/workspace/sidebar/helper` | `overrides/workspace/sidebar-helper.tsx`: íconos de los ítems `mawesi_waiting` (bandeja), `mawesi_worklogs` (reloj), `mawesi_wiki` (libro) y `mawesi_workload` (personas); re-exporta todo lo demás |
| `components/navigation/top-navigation-root` | `overrides/navigation/top-navigation-root.tsx`: envuelve la barra superior en `.mawesi-topbar` (`display: contents`, sin cambiar el layout) para pintarla en blanco sobre el gradiente. Con el diseño nuevo dibuja `design/top-band.tsx` en su lugar |
| `components/core/app-header` | `overrides/core/app-header.tsx`: diseño nuevo: el encabezado de cada pantalla es parte de la banda y, dentro de un proyecto, lleva sus secciones como pestañas (`design/project-tabs.tsx`, con la lista de Plane `use-navigation-items`). Diseño de siempre: el de Plane tal cual |
| `components/home/root` | `overrides/home/root.tsx`: diseño nuevo: mapa de tareas y "Tus tareas" alrededor del Inicio de Plane (ver "Diseño nuevo"). Con el de siempre devuelve el de Plane sin envolver |
| `components/issues/title-input`, `components/issues/issue-detail/detail-meta-row` | `overrides/issues/title-input.tsx` y `detail-meta-row.tsx`: diseño nuevo: en la página de la tarea, un portal los lleva a la banda (`design/slots.ts`); en la vista rápida quedan donde Plane los pone. Diseño de siempre: los de Plane tal cual. `detail-meta-row` agrega debajo, en los dos diseños, la franja del empleado AI (`detail/agent-strip.tsx`) |
| `components/workspace/sidebar/project-navigation` | `overrides/workspace/project-navigation.tsx`: pasa la prop `additionalNavigationItems` (existe en Plane, CE no la usa) con el ítem "Tabla" y dibuja debajo el árbol "Carpeta > Lista" (`folders/module-tree.tsx`), armado con los módulos `"Carpeta / Lista"`. Solo en el modo de menú "acordeón" (el de por defecto). El árbol es la única forma de ordenar listas: menús "⋯" para crear/renombrar/mover/borrar (`folders/tree-dialog.tsx`; mismos permisos que la API de módulos: crear/editar admin y miembro, borrar admin o creador) y el ítem "Módulos" de Plane se oculta con CSS (`folders/tree.css`, dentro de `[data-mawesi=project-nav]`) porque Plane lo arma en `baseNavigation` sin prop para quitarlo. Respeta el interruptor `module_view` del proyecto. Los ítems propios salen de `projects/nav-items.ts` |
| `components/issues/issue-layouts/properties/all-properties` | `overrides/issues/all-properties.tsx`: chip de horas al final de las propiedades de la tarjeta (tablero y lista). El contenedor de Plane queda en `contents` para compartir el flex. Los totales se piden en lote por proyecto (`worklog/totals.ts`). Pasa a Plane `displayProperties` apagando las propiedades sin valor (prioridad, fechas, responsables, etiquetas, estimado, lista, ciclo) y la lista/ciclo de la ruta actual, como Linear; el estado se apaga solo cuando la vista está agrupada por estado (lee `group_by` de `useIssues(useIssueStoreType()).issuesFilter`) |
| `components/issues/issue-layouts/kanban/default` | `overrides/kanban/kanban-default.tsx`: con `group_by=state` y sin subgrupos, las columnas vacías arrancan plegadas (franja de 44px de Plane). En `collapsedGroups.group_by` se guarda lo que la persona eligió: `<estado>` = la plegó, `open:<estado>` = la abrió (`board/folding.ts`). Envuelve `handleCollapsedGroups` |
| `components/project/form` | `overrides/project/form.tsx`: bloque "Logo con imagen" (`projects/logo-upload.tsx`, solo admins) arriba del formulario de Plane, que se vuelve a montar (`key` = url de la imagen) porque guarda una copia de `logo_props` y la manda entera en "Update project" |
| `components/issues/issue-layouts/kanban/headers/group-by-card` | `overrides/kanban/group-by-card.tsx`: con `group_by=state` y sin subgrupos, suma al encabezado de la columna el límite WIP (`conteo/límite`, rojo si se pasa; el conteo es el de Plane con los filtros actuales) y el ícono ⓘ con la definición de terminado (`board/use-board.ts`, un pedido por proyecto) |
| `components/relations` | `overrides/relations/index.tsx`: suma "Empieza antes/después de" y "Termina antes/después de" (start_before/after, finish_before/after: el backend de Plane CE ya los guarda) a `ISSUE_RELATION_OPTIONS` y a `useTimeLineRelationOptions` (con textos propios). Sus inversos se agregan a `REVERSE_RELATIONS` (objeto exportado de `@plane/constants`) en `dependencies/register.ts` |
| `components/modules/analytics-sidebar/issue-progress` | `overrides/modules/issue-progress.tsx`: no dibuja "Progress" en el panel de una lista sin fechas (Plane mostraba "Invalid date. Please enter valid date.") |
| `components/analytics/work-items/created-vs-resolved` | `overrides/analytics/created-vs-resolved.tsx`: copia del gráfico "Created vs Resolved" con un `stackId` distinto por curva (Plane les pone el mismo: apila las curvas y "Created" se ve como creadas + resueltas). Los datos los arma `views/analytics.py`. Revisar al subir Plane |
| `components/issues/issue-detail-widgets/relations/root` | `overrides/issues/relations-collapsible.tsx`: la sección "Relaciones" sale abierta al entrar a cada tarea (detalle y peek); Plane la arranca cerrada (`openWidgets` por defecto no incluye `relations`) y las relaciones migradas de ClickUp quedaban escondidas. Si se cierra, queda cerrada hasta abrir otra tarea. E2E `web/e2e/relations.py` |
| `components/common/breadcrumb-link` | `overrides/common/breadcrumb-link.tsx`: traduce la miga "Work Items" (Plane la escribe en inglés) y no pinta la miga "Modules" (href `/projects/<id>/modules/`); las listas se ordenan solo desde el árbol. El resto de migas las pinta Plane |
| `helpers/cover-image.helper` | `overrides/helpers/cover-image.ts`: `handleCoverImageChange` completa `cover_image` con `window.location.origin` cuando sale relativa (con `API_BASE_URL=""` Plane manda `/api/assets/...` y `User.cover_image` es URLField → 400 al cambiar el cover del perfil). Quitar si Plane lo arregla |
| `hooks/oauth/extended` | `overrides/auth/oauth-extended.tsx`: punto de extensión de Plane para logins extra (en CE devuelve vacío). Suma "Continue with Microsoft" si `GET /api/mawesi/auth-providers/` dice que está configurado |

## Rutas y menú

- `ext/routes.ts` repite la cadena de layouts de Plane (`(all)/layout` → `[workspaceSlug]/layout` → `(projects)/layout`)
  para que `:workspaceSlug/mawesi/horas` quede dentro del workspace (Plane fusiona por archivo de layout).
  `scripts/assemble-web.sh` falla si Plane renombra alguno.
- Horas tiene 2 pestañas (`?vista=mes` en la URL): "Detalle" (`worklogs/report/`, hasta 5.000 registros) y "Por mes"
  (`worklogs/summary/?by=project|member|module`, sumado en la base con `TruncMonth`; "Lista" toma la primera lista
  de la tarea para no contar 2 veces). Cada celda abre el Detalle filtrado. Cliente = proyecto.
- `ext/routes.ts` también repite la cadena de ajustes (`(settings)/layout` → `settings/projects/layout` →
  `settings/projects/[projectId]/layout`) para `…/settings/projects/:projectId/mawesi-campos`.
- `ext/routes.ts` cuelga `…/projects/:projectId/mawesi-tabla` (vista Tabla) del layout de proyecto de Plane
  (`PROJECT_LAYOUT`), así `ProjectAuthWrapper` controla el acceso y carga estados y módulos.
  Cambios en grupo (casillas + barra, admins y miembros): estado, prioridad, agregar responsable y mover a lista. Plane CE
  no tiene API de cambios en grupo (solo borrar y archivar), así que `table/bulk.ts` manda un pedido de Plane por tarea,
  5 a la vez: PATCH de la tarea, y para la lista `POST …/issues/<id>/modules/` (`modules` + `removed_modules`: queda solo
  en la nueva). Historial, avisos, reglas y dependencias como a mano. Las rechazadas vuelven atrás y quedan marcadas; el aviso de dependencias por tarea se calla
  (`withoutDependencyToast`) y sale un resumen. E2E `web/e2e/table.py`.
  Solo se dibujan las filas y las columnas de campos a la vista (`table/window.ts`): con 865 tareas y 18 campos la página
  tenía 450.000 nodos y cada tecla tardaba segundos. Condiciones para que siga andando: toda fila mide `ROW_HEIGHT` justo,
  toda columna de campo `PROPERTY_WIDTH`, y lo que recibe `TableRow` no cambia si no cambian sus datos (por eso `useT`
  devuelve siempre la misma función). Buscar, ordenar, marcar y exportar trabajan sobre todas las filas. Si el servidor no
  manda todas (`truncated`, tope `MAX_ROWS`), busca él (`?search=`). E2E `web/e2e/table_big.py`.
- Filtros en la URL (`lib/use-url-filters.ts`): la Tabla (`module`, `closed`, `q`, `sort`) y Horas. Así siguen ahí al abrir
  una tarea y volver.
- El aviso del cronómetro (`worklog/running-timer.tsx`) se monta en el envoltorio de `top-navigation-root`, fuera de
  `.mawesi-topbar` (que pinta todo en blanco).
- Carga de trabajo: `:workspaceSlug/mawesi/carga` (misma cadena de layouts que Horas) + ítem en
  `WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS` (`registerWorkloadNav`). API `GET /api/mawesi/workspaces/<slug>/workload/`
  y `PUT …/workload/capacity/` (`workload.py`): la vista Workload de ClickUp. Restante de las tareas abiertas repartido en
  partes iguales entre los días hábiles de su inicio a su vencimiento (calendario del SLA) y entre sus responsables;
  capacidad por persona en `mawesi_workload_capacities` (migración `0011`, 8 h si no hay fila); "Sin programar" = sin
  fechas, vencidas, sin estimado.
- Wiki: `:workspaceSlug/mawesi/wiki` (misma cadena de layouts que Horas) + ítem "Wiki" en
  `WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS` (`registerWikiNav`; si no está fijado, Plane lo pone en "More").
  API `GET /api/mawesi/workspaces/<slug>/wiki/?q=` (`views/wiki.py`): Páginas de los proyectos donde la persona es
  admin o miembro, sin archivadas, privadas solo de su dueño; busca sin tildes con `translate()` de Postgres.
- Escribir Páginas con un token: `POST /api/mawesi/workspaces/<slug>/pages/convert/` (`views/pages.py`) pasa el HTML
  al documento del editor. Desde v1.5 el servidor `live` solo atiende a la API, con `LIVE_SERVER_SECRET_KEY`; la
  dirección sale de `LIVE_BASE_URL` o, si falta, de `http://live:3000`. La usa `mws page-write` (CLI 1.1.0 o mayor).
- SLA (`plane_mawesi/sla.py`, `views/sla.py`, tabla `mawesi_sla_policies`): una política por proyecto (plazo por
  prioridad en horas hábiles, horario, días, festivos de Colombia, lista opcional). Se configura en
  `…/settings/projects/:projectId/mawesi-sla` (ítem "SLA" junto a "Campos"). Chip en la tarjeta (envoltorio de
  `all-properties`, pedidos juntados con `lib/batcher.ts` y repetidos cada minuto con un reloj por pestaña,
  `lib/refresh.ts`; sin política en el proyecto no se piden) y, en el detalle, el plazo arriba de la columna y "Tiempo por estado". El tiempo
  por estado sale de `IssueActivity(field="state")`; los cerrados usan `Issue.completed_at`.
- Plantillas de tarea (`plane_mawesi/templates.py`, `views/templates.py`, tabla `mawesi_task_templates`): prioridad,
  lista, responsables, checklist y subtareas. Las tareas se crean con `IssueCreateSerializer` de Plane + su
  `issue_activity` (al hacer commit), igual que crearlas a mano. Las subtareas se crean al revés porque Plane las lista
  de la más nueva a la más vieja. Se configuran en `…/settings/projects/:projectId/mawesi-plantillas`; se usan desde el
  menú "⋯" de una lista del árbol (tarea nueva) y con el menú "⋯" del detalle (subtareas para una tarea existente).
- Tareas que se repiten (`plane_mawesi/recurrence.py`, `views/recurrence.py`, `tasks.py`, tabla `mawesi_recurrences`):
  la regla apunta a la ocurrencia vigente; `run_recurrences` (Celery, cada minuto, horario cargado en
  `django_celery_beat` por la migración `0006`) crea la siguiente al completarla o al llegar su vencimiento, con
  `create_issue` de plantillas y `crum.impersonate` del autor de la regla. Se pone desde el menú "⋯" del detalle; el resumen "Repetir" sale en la columna solo si la tarea se repite.
- Reglas automáticas (`plane_mawesi/automations.py`, `views/automations.py`, tabla `mawesi_automations`): "Cuando se crea /
  entra a una lista / cambia estado / cambia prioridad → asignar, estado, prioridad, etiquetas, vencimiento, subtareas de
  plantilla". El disparo es el historial de Plane: su tarea `issue_activity` guarda con `bulk_create` (sin post_save),
  así que se leen sus filas en `task_postrun` (señales de Celery conectadas en `apps.py`); las filas creadas de a una
  llegan por `post_save`. Las acciones escriben su historial con `comment="mawesi-automation"`, que no dispara reglas.
- Funciones de Azure DevOps (ver README):
  - Estimado (`estimates.py`, tabla `mawesi_issue_estimates`): panel en el peek y el detalle; el chip de horas de la
    tarjeta pasa a "hecho / estimado". Historial con `field="estimate_hours"` (lo pinta `estimates/estimate-activity.tsx`).
  - Tablero (`board.py`, tablas `mawesi_state_limits` y `mawesi_card_rules`): `…/settings/projects/:projectId/mawesi-tablero`.
    Los colores de tarjeta NO editan Plane: `board/card-style.tsx` deja una marca oculta dentro de las propiedades (envoltorio
    de `all-properties`) y `board/card-style.css` pinta con `:has()` la tarjeta (`.group/kanban-block > a`) o la fila
    (`.group/list-block`). Si Plane cambia esas clases, los colores dejan de verse (lo cubre `web/e2e/board.py`).
  - Capacidad (`capacity.py`, tablas `mawesi_cycle_capacities` y `mawesi_cycle_plans`) y Flujo (`flow.py`, sin tablas: lee
    `IssueActivity(field="state")`): rutas `…/projects/:projectId/mawesi-capacidad` y `…/mawesi-flujo` en `PROJECT_LAYOUT`,
    ítems "Capacidad" y "Flujo" en el menú del proyecto (mismo `additionalNavigationItems` que "Tabla").
  - Repositorios (`code.py`, tablas `mawesi_code_repos` y `mawesi_code_links`): `:workspaceSlug/settings/mawesi-repos` cuelga
    del layout de Configuración del workspace (`WORKSPACE_SETTINGS_LAYOUT` en `ext/routes.ts`). `registerWorkspaceSettings`
    agrega el ítem a `GROUPED_WORKSPACE_SETTINGS[DEVELOPER]`, su ícono a `WORKSPACE_SETTINGS_ICONS` y la URL a
    `WORKSPACE_SETTINGS_ACCESS` (el layout de Plane autoriza por URL: sin esa entrada muestra "no autorizado").
    `sync_code_repos` corre cada 5 minutos (migración `0008`). Cierra tareas con `issue.save()` + su fila de historial
    (`comment="mawesi-code"`), como las reglas.
- Dependencias (`dependencies.py`, tabla `mawesi_dependency_policies`): `urls.GUARDED` repite 5 rutas de Plane (detalle de
  tarea web y v1, `issue-relation` web y `relations` v1) con subclases de sus vistas que primero miran las dependencias
  (409 `dependency_blocked` / 400 `dependency_cycle`) y después llaman a Plane con argumentos con nombre (sus decoradores de
  permisos leen `slug` de kwargs). Lo cubre `test_contrato_plane.py::test_rutas_que_tapan_las_dependencias`. Lo automático
  (soltar, correr fechas) se dispara con las mismas filas del historial que las reglas (`automations.dispatch` llama a
  `dependencies.dispatch`) y se aplica con la tarea `issue_activity` de Plane (historial y avisos como un cambio a mano).
- Tipos de tarea (`types.py`, tablas `mawesi_type_fields` y `mawesi_module_types`, migración `0010`): usa `db.IssueType`,
  `ProjectIssueType` y `Issue.type` de Plane. Nunca marca `IssueType.is_default`: la API pública de Plane lo asigna al crear.
  El "por defecto del proyecto" va en `ProjectIssueType.is_default`. Lo cubre `test_contrato_plane.py::test_tipos_de_plane_para_tipos_de_tarea`.
- Analytics "Created vs Resolved" (`views/analytics.py`): `urls.ANALYTICS` repite `advance-analytics-charts` (workspace y
  proyecto) con subclases que solo cambian `work_item_completion_chart`. Empieza en la tarea más vieja, no en la fecha de
  creación del workspace o proyecto, y "Resolved" va por `completed_at`. Ciclos y listas siguen con lo de Plane. Lo cubre
  `test_contrato_plane.py::test_graficos_de_analytics_que_reemplazamos`.
  La web muestra el motivo de un 409/400 escuchando `XMLHttpRequest` (`dependencies/blocked-toast.ts`): Plane deshace su
  cambio optimista pero su aviso es genérico.
- `ext/nav.ts` agrega "Campos", "SLA", "Plantillas", "Reglas" y "Tablero" a `GROUPED_PROJECT_SETTINGS[WORK_STRUCTURE]`, `PROJECT_SETTINGS_FLAT_MAP` y
  `PROJECT_SETTINGS_ICONS` (objetos exportados de Plane, mutables).
- `ext/nav.ts` agrega "Te toca", "Horas", "Wiki" y "Carga de trabajo" a `WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS` (arreglo exportado de Plane). Aparecen
  en "More" (como Vistas/Análisis) y cada usuario puede fijarlo. El label no existe en el i18n de Plane: se muestra tal cual.
  Es un getter con el idioma del momento, y Plane lo copia dentro de un `useMemo` en 3 archivos (menú, "Más" y la ventana para
  personalizarlo): `text-patches.ts` les agrega el idioma a las dependencias. Sin eso, la primera entrada queda en inglés.

Imports de Plane desde ext/: **solo** en `web/ext/plane.ts` (adaptador único). Lo que usa nada más la banda nueva está en
`web/ext/design/plane.ts`, para que no se descargue con el diseño de siempre. Y lo que usa solo "Te toca" (el editor de los
comentarios), en `web/ext/waiting/plane.ts`, por lo mismo.
Íconos: **solo** de `web/ext/ui/icons.tsx` (dibujos de Lucide copiados). No importar `lucide-react`: la web de Plane v1.5 ya no
lo trae.

Trampa conocida (modales): el peek de Plane se cierra con cualquier clic fuera de él
(`hooks/use-peek-overview-outside-click.tsx`) y los modales viven en un portal. Plane lo evita con banderas
fijas de su store. En ext/ usar SIEMPRE `ui/modal.tsx` (MawesiModal) y `ui/confirm.tsx`, que llevan
`data-prevent-outside-click` en toda la capa; nunca `ModalCore`/`AlertModalCore` de Plane.

Trampa conocida (API): `APIService.get(url, params)` de Plane esparce el 2º argumento en la config de axios.
Los query params van como `this.get(url, { params: {...} })`. Pasarlos directo los pierde sin error.

Trampa conocida: los métodos de los stores MobX de Plane (`action`, no `action.bound`) pierden `this` al
desestructurarlos. Usar las funciones flecha del store raíz (p. ej. `useIssueDetail().fetchActivities`).

## Inyecciones

| Dónde | Qué |
|---|---|
| `apps/web/app/entry.client.tsx` (en memoria, vía plugin `transform`) | `import "ext/register"` |
| `@plane/blocks/emoji-icon-picker` (módulo virtual en `vite.ext.config.ts`, como los logos de marca) | Reexporta todo y pisa `Logo` con `ext/projects/logo.tsx`: si `logo_props.image.url` existe dibuja la imagen, si no el emoji/ícono de Plane. Desde `ext/` el import llega al original (`PlaneLogo` en `ext/plane.ts`). El build falla si nadie importa el paquete |
| `store/user/profile.store.ts` (en memoria, `ext/text-patches.ts`, sección "Idioma") | Espera a que el idioma del perfil esté puesto antes de dibujar. Plane lo lanzaba sin esperar, y en un navegador sin idioma guardado quedaba en inglés lo que se dibuja una sola vez (bandeja, avisos, fechas). E2E `language.py` |
| `packages/i18n/dist/index.js` (en memoria, `ext/text-patches.ts`, sección "Idioma") | Sin idioma guardado usa el del navegador si es español (Plane abre en inglés) y exporta `i18nInstance`, que `ext/plane.ts` reexporta. Con ella `ext/locale.ts` le dice el idioma a date-fns (`setDefaultOptions`) y al `lang` del HTML, y `tNow()` da los nombres del menú, que `ext/nav.ts` declara como getters. Para fechas y números propios, `pageLocale()` (`ext/lib/page-locale.ts`) y nunca `undefined`: con `undefined` manda el idioma del navegador y no el del perfil |
| `packages/utils/dist/index.js`, `packages/blocks/dist/property-select/index.js` y `issue-detail/sidebar-sections.tsx` (en memoria) | Fecha corta `PP`/`PPp` (la de cada idioma) en lugar de `MMM dd, yyyy`; el calendario recibe el idioma de date-fns (`locale`) |
| Encabezados de Configuración, `sidebar/sidebar-wrapper.tsx`, login (`auth-header`, `auth-screens/header`, `terms-and-conditions`, `packages/blocks/dist/auth`) y las dos pantallas de invitación (`(all)/invitations`: el rol; `(all)/workspace-invitations`, la que abre el enlace del correo: toda) (en memoria) | Textos fijos en inglés: con una clave de Plane si existe, si no con `tPlane()` (`ext/plane-texts.ts`, alias `@mawesi/plane-texts`). `tPlane()` no avisa a React que cambió el idioma: el componente tiene que usar `useTranslation()` |
| Historial de la tarea (`activity/actions/helpers/activity-block.tsx`), actividad del perfil (`core/activity.tsx`) y avisos (`notification-card/content.tsx`) (en memoria) | Plane arma esas frases en inglés en unos 20 archivos. Se traducen donde se dibujan, pedazo por pedazo: `ext/plane-activity.ts` (alias `@mawesi/plane-activity`) con la lista de `ext/lib/activity-phrases.ts`. Lo que está en `font-medium` es lo que escribió la persona y no se toca. Una frase nueva de Plane se ve en inglés, no rompe nada |
| Encabezados de una lista, un ciclo, una vista y Páginas, el "+" de las columnas, la zona de borrar del tablero, "¿Guardar este borrador?", Análisis, la lista sin agrupar, las pestañas y el orden de Páginas, y la pantalla de página no encontrada (en memoria) | Textos fijos en inglés, con `SPANISH({ attrs, texts })` en `ext/text-patches.ts`: un texto más es una palabra en esa lista y su traducción en `ext/plane-texts.ts`. Las migas las traduce `overrides/common/breadcrumb-link.tsx` |
| `(projects)/_sidebar.tsx` y `sidebar/sidebar-wrapper.tsx` (en memoria) | Celular: el menú abre cerrado. Plane lo dibuja dos veces y cada copia hacía "alternar" al cargar; además `onCollapsedChange` volvía a guardar el valor viejo. Sacar cuando Plane lo corrija (E2E `language.py`) |
| `issue-detail/description-overflow.tsx`, `issue-activity/root.tsx`, `sidebar-sections.tsx`, `sidebar-group.tsx`, `parent-select.tsx`, `issue-detail-widgets/action-buttons.tsx` y `attachment/attachment-item-list.tsx` (en memoria, `ext/text-patches.ts`, sección "Detalle de la tarea") | Descripción entera (Plane la corta a 140 px), comentarios primero y con su cantidad, un solo grupo "Detalles" en dos columnas donde entra, la autoría en un renglón, botones de la barra con texto, adjuntos en grilla con las imágenes primero. Lo que importan esos archivos sale de `ext/detail/plane-hooks.ts` (alias `@mawesi/detail`). E2E `detail.py` |
| `kanban/default.tsx`, `kanban/block.tsx`, `kanban/swimlanes.tsx`, `modules/(detail)/[moduleId]/page.tsx` y `modules/(detail)/header.tsx` (en memoria, `ext/text-patches.ts`, sección "Diseño") | Columnas del tablero de 280px (vacías 200px) en vez de 350px; título de la tarjeta en hasta 2 líneas (`kanban/block.tsx`); panel de la lista cerrado por defecto (`module_sidebar_collapsed` = `"true"`). El build falla si Plane cambia el texto |

| `comments/card/display.tsx` (en memoria, `ext/text-patches.ts`) | El texto de cada comentario sale de `ext/detail/lazy-text.tsx` (alias `@mawesi/comment-text`), que carga el editor de Plane recién cuando el comentario está cerca de verse. E2E `agent.py` |
| `issue-detail/root.tsx` (en memoria, `ext/text-patches.ts`, sección "Detalle de la tarea") | `data-mawesi="task-layout"` en el contenedor y `<TaskBand>` adentro (alias `@mawesi/design`, `ext/design/plane-hooks.tsx`): la banda de la tarea del diseño nuevo. Mientras está, marca el contenedor con `data-mw-task`. Con el de siempre no dibuja nada |
| `components/home/user-greetings.tsx` (en memoria, misma sección) | `data-mawesi="home-greeting"` en el saludo de Plane: el diseño nuevo lo esconde, porque tiene el suyo. Además, la fecha en el idioma del perfil (Plane la fija en inglés) y el saludo en español entero (Plane arma "Buenos" + "tardes") |
| `power-k/ui/modal/search-menu.tsx`, `search-results.tsx`, `search-results-map.tsx` y `commands-list.tsx` (en memoria, sección "Idioma") | Búsqueda de Ctrl + K y de la barra: sus títulos en el idioma del perfil, y las opciones ("Cambiar tema…") antes que los resultados. `cmdk` no reordena los grupos: manda el orden en que se dibujan. Si una versión nueva de `cmdk` los ordena por puntaje, lo avisa `web/e2e/language.py` |

## Diseño nuevo (`ext/design/`)

Los dos diseños viven en la misma versión y cada navegador usa uno. **El nuevo es el de por defecto** (`DEFAULT` en `design/mode.ts`).

| Qué | Cómo |
|---|---|
| Pasar al de siempre | Botón "Diseño anterior" de la banda, o abrir cualquier pantalla con `?diseno=anterior` (sirve aunque la pantalla nueva no abra) |
| Pasar al nuevo | Botón "Diseño nuevo" de la barra de siempre, o `?diseno=nuevo` |
| Volver al de siempre para todos | Cambiar `DEFAULT`, o volver a una imagen anterior al cambio: quien no eligió no tiene nada guardado |
| Dónde se guarda | `localStorage` (`mawesi_design`), y solo lo que la persona eligió. Ni la base ni una versión nueva lo cambian |
| Si la banda falla | `design/boundary.tsx` pasa solo al de siempre y lo avisa. Vale para esa pestaña (`sessionStorage`): no cambia lo elegido, así una falla de un momento no deja a nadie en el de siempre. Si falla otra pieza, desaparece esa pieza |

- `design/mode.ts` lee el diseño una sola vez, antes de dibujar. También cuida la marca en `<html>`: React la borra al arrancar. Cambiarlo siempre recarga la página: no queda nada del otro.
- Todo `design/design.css` cuelga de `:root[data-mawesi-design="new"]` (`web/tests/design.test.ts` falla si una regla queda afuera). Los envoltorios eligen al cargar (`isNew ? Next : …`): con el de siempre no se dibuja nada nuevo ni se descarga el código de la banda, las pestañas, el recorrido o el Inicio. Sí hay 2 o 3 archivos compartidos más por pantalla (entre 18 y 25 KB de 6,3 MB), por cómo se reparte el código.
- Velocidad: en `design/design.css`, `:has()` solo va en elementos chicos (`web/tests/design.test.ts` lo cuida). En un contenedor que Plane llena, cada cosa que agrega hace recalcular los estilos de la página entera: Plane crea un editor por comentario y por nota adhesiva, y una tarea con 46 comentarios bloqueaba el navegador más de 10 s. En su lugar, una marca puesta por el componente o el selector `~`. `web/e2e/design.py` compara el costo de los estilos contra el diseño de siempre con 46 comentarios y 30 notas.
- El menú lateral arranca cerrado en el nuevo. Plane guarda eso en `app_sidebar_collapsed`, que es de los dos: se guarda el valor anterior y se devuelve al volver.
- `design/top-band.tsx` reemplaza la barra de Plane con las piezas de Plane. Al actualizar, comparar con `components/navigation/top-navigation-root.tsx`: lo que Plane agregue ahí hay que sumarlo.
- Tema claro u oscuro (`design/theme-button.tsx`): un botón de la banda que cambia sin recargar. Guarda en el perfil con `updateUserTheme` de Plane, igual que Preferencias, donde siguen "Preferencia del sistema" y los demás temas. `next-themes` y `PriorityIcon` entran por `design/plane.ts`.
- Al sumar un control a la banda, mirar el celular: con el cronómetro prendido hay uno más y no puede quedar afuera el botón para volver. La E2E mide 14 anchos, en los dos idiomas y con el contador de "Te toca" puesto.
- Inicio (`overrides/home/root.tsx`, `design/home-view.tsx`): arriba, un mapa con las tareas que se movieron en los últimos 7 días hábiles y por quién pasaron; abajo, "Tus tareas" y el Inicio de Plane completo, sin su saludo. Si lo nuestro falla, queda el de Plane. `GET /api/mawesi/workspaces/<slug>/home/` (`plane_mawesi/home.py`), de solo lectura y solo con los proyectos de quien llama. "Quién la tuvo" es quien hizo lo último en la tarea, no su responsable: muchas no tienen. El computador dibuja `tasks` (9 tareas). El celular muestra 3 días y no 7: las que se cerraron antes no tienen línea ahí y su lugar lo toman las de `more`, que el servidor elige con `PHONE_DAYS` (está en `home.py` y en `home-map.tsx`: cambiar los dos). "Primero, las que pasaron por ti" sale solo si alguna de las que se ven trae `yours`. La hoja de estilos apunta a clases de Plane en `.mw-home-plane` (saludo, títulos y bloques vacíos): mirarlo al actualizar.
- Recorrido (`design/trip.tsx`): `GET /api/mawesi/workspaces/<slug>/projects/<id>/issues/<id>/trip/` (`plane_mawesi/trip.py`). Sale del historial de Plane y de las horas; no guarda nada.
- "Pasar a…" (`design/pass-dialog.tsx`) usa las acciones de Plane para responsables y comentarios: historial, avisos y permisos son los de siempre.
- E2E `web/e2e/design.py`.

## Te toca (`ext/waiting/`, `plane_mawesi/waiting.py`)

`/<workspace>/mawesi/te-toca/`: lo que espera por la persona en todos sus proyectos, para leerlo y resolverlo sin abrir cada
tarea. Está en los dos diseños; en el nuevo, además, la banda dice cuántas esperan. No guarda nada ni agrega tablas.

| Grupo | Cuándo aparece | Cuándo se va |
|---|---|---|
| Te preguntaron | Alguien te mencionó en un comentario de una tarea abierta | Al comentar o al cambiar el estado |
| Para aprobar | Está en revisión, el último comentario es de un empleado AI, y eres responsable o ese comentario te nombra | Al cambiar de estado, o si comenta una persona |
| Vencidas | Está a tu nombre, abierta, y su fecha ya pasó | Al cambiar la fecha o cerrarla |
| Sin dueño | Como "Para aprobar", pero ninguna persona del proyecto es responsable. La ve todo el proyecto | Cuando alguien la toma |

- Lo de hace más de 30 días va aparte, cerrado, y no cuenta.
- Orden: por día, lo más nuevo primero. Las del mismo día, por la hora del comentario que se muestra; una vencida sin comentarios, por cuándo se creó.
- Los estados se reconocen por el nombre, en español o inglés (`REVIEW`, `APPROVED` y `PROGRESS` en `waiting.py`). Si el proyecto no tiene uno para lo aprobado o para devolver, esa acción no aparece.
- `GET /api/mawesi/workspaces/<slug>/waiting/`, de solo lectura y solo con los proyectos donde quien llama es miembro. `?only=counts` da el número de la banda, que se pide cada 2 minutos. No manda el texto de los comentarios: la pantalla pide a Plane el que se está leyendo, con los permisos de Plane.
- Las menciones se buscan en el HTML del comentario (`entity_identifier="<id>"`): Plane no las guarda en `issue_mentions` cuando vienen de un comentario. Contrato: `test_waiting.py::test_plane_guarda_la_mencion_como_la_buscamos`.
- Las acciones (`waiting/use-actions.ts`) usan los servicios de Plane (`IssueService`, `IssueCommentService`) y no sus stores, que esperan tener la tarea cargada. Antes de cambiar el estado o los responsables se comprueba que la tarea siga igual, también su último comentario: si llegó uno nuevo, se avisa y no se aprueba lo que nadie leyó. "Devolver" comenta primero y después cambia el estado; si el servidor frena el cambio, borra el comentario.
- Un aviso con "Deshacer" va siempre por `ui/undo-toast.ts`: Plane no cierra el aviso al usar su botón, y un segundo clic repetiría los pedidos.
- Plane pone los avisos abajo a la derecha, justo sobre "Aprobar" y "Devolver". `waiting.css` los sube por encima de los botones mientras esta pantalla está abierta (`data-mw-turn`): con `anchor()`, que sigue la altura real, y con una altura fija donde el navegador no lo sabe.
- El comentario se muestra con `LiteTextEditor` de Plane en solo lectura, uno a la vez: cada uno es un editor entero.
- Los archivos de la tarea (`waiting/files.tsx`) se ven en "Para aprobar" y en "Sin dueño", con la lista que ya da Plane. Uno abierto a la vez: el más nuevo que se pueda ver. Plane manda los PDF como descarga (no están en `INLINE_SAFE_MIME_TYPES`) y no se cambia: la pantalla trae el archivo y lo muestra con el tipo `application/pdf` puesto a mano, para que nada con nombre de PDF se abra como página. Si el navegador no muestra PDF o pesa más de 25 MB, se ofrece la descarga.
- Teclas: A aprueba y D devuelve (`keyReader` en `logic.ts`). No hacen nada hasta que el comentario se ve, al escribir, con una ventana abierta, ni dentro del segundo que sigue a otra letra: Plane usa secuencias ("g" y "a" lleva a otra pantalla).
- Aprobar varias: se aprueba lo marcado tal como estaba al marcarlo. Lo que cambió desde entonces, o lo que el servidor frena, no se aprueba y el aviso dice cuáles son. Van de a una, para no cargar el servidor.
- E2E `web/e2e/waiting.py`.

## Empleados AI en la tarea (`plane_mawesi/mentions.py`, `plane_mawesi/agent_status.py`, `ext/detail/agent-strip.tsx`)

**Menciones.** Los empleados AI escriben por la API, y su "@Ana Rojas" llega como texto: Plane no le avisa a nadie.

- `urls.COMMENTS` repite las 3 rutas de Plane que crean comentarios, con `_link_mentions` delante: si quien escribe es un empleado AI, cada "@Nombre" que corresponde a **una sola persona** del proyecto se vuelve la mención que arma el editor de Plane. Todo lo demás lo hace Plane. Contrato: `test_contrato_plane.py`.
- Se cambia el pedido y no el comentario guardado, porque `IssueComment.save()` saca de ese HTML el texto plano y la copia en `Description`.
- Ante la duda el texto queda igual: nombre de pila repetido (los empleados AI también cuentan), otro apellido, código y enlaces. Mencionar a un empleado AI no se convierte.
- Si algo falla, el comentario se publica como llegó.
- El correo y el aviso los manda Plane, y solo desde la ruta de la web (`/api/workspaces/…`), que es por donde escriben los empleados AI. Desde `/api/v1/` la mención llega a "Te toca", sin correo: Plane no avisa desde ahí.

**Franja.** `GET /api/mawesi/workspaces/<slug>/projects/<id>/issues/<id>/agent/` da en qué está el empleado AI: sin empezar, trabajando, espera a una persona o entregada. No guarda nada.

- Usa los mismos nombres de estado que "Te toca" (`waiting.py`) y las mismas reglas: si la franja dice que espera a una persona, a ella le aparece en "Te toca". Lo cubre `test_agent_status.py::test_la_franja_y_te_toca_dicen_lo_mismo`.
- Una mención queda contestada cuando la persona comenta o cambia el estado.
- Sin franja: si ningún empleado AI tiene que ver, si está cancelada, y en los estados que no dicen de quién es el turno (bloqueada, pruebas de usuario…).
- Se pide al abrir la tarea, al cambiar el estado, los responsables o los comentarios, y cada minuto.

**Comentarios** (`detail/lazy-text.tsx`). Plane usa un editor entero por comentario, y cada editor que se cierra obliga a calcular de
nuevo los estilos de toda la lista: con 147, cambiar de pestaña congelaba el navegador varios segundos.

- El editor se carga 700 px antes de que el comentario se vea y se cierra a los 3000 px. Mientras tanto va su texto sin formato.
- La tarjeta lleva `content-visibility: auto`, puesto por código en el elemento con el id del comentario. Se saca al editarlo, porque
  recortaría la lista de menciones.
- El comentario de un enlace (`#comment-<id>`) se carga de entrada y se mantiene a la vista hasta que la página se queda quieta: Plane
  desplaza una sola vez, y lo que se carga en el camino corre el destino.
- Si Plane cambia los ids `<id>` o `comment-<id>` de `comments/card`, los comentarios cargan todos su editor, como antes.

- E2E `web/e2e/agent.py`.

## Backend

Cero archivos de Plane editados. Se activa con `DJANGO_SETTINGS_MODULE=plane_mawesi.settings` en la imagen.
Internos de Plane que importamos (cubiertos por `tests/test_contrato_plane.py`): `plane.settings.production` / `.test`,
`plane.urls.urlpatterns`, `plane.app.views.base.BaseAPIView`, `plane.api.views.base.BaseAPIView` (+ `APIKeyAuthentication`),
`plane.app.permissions.ROLE`, `plane.db.models.project.ProjectBaseModel`, `plane.db.models.workspace.WorkspaceBaseModel`,
`Issue.issue_objects`, campos de `IssueActivity`, `Cycle`/`CycleIssue`/`IssueAssignee`/`State` y que `Issue.save()` ponga
`completed_at`.
Logo del proyecto (`views/project_logo.py`): `S3Storage().upload_file` (sin `request`: con MinIO apuntaría al host del navegador), `FileAsset` tipo `PROJECT_COVER` creado sin el flujo de subida de Plane (ese flujo lo pondría de portada) y servido por `/api/assets/v2/static/<id>/`; la imagen va en `Project.logo_props.image`.
Empleados AI (`agents.py`, comando `mawesi_agents`): crean `User` normales (no `is_bot`: Plane filtra `member__is_bot=False` en responsables, búsqueda y reportes), `WorkspaceMember`/`ProjectMember` + `ProjectUserProperty` como `ProjectMemberListCreateAPIEndpoint`, `APIToken` (`label`, `user_type=0`) que usa `APIKeyAuthentication`, y el avatar como `FileAsset` `USER_AVATAR` sin workspace + `User.avatar_asset`. Contrato: `test_agents.py::test_el_token_actua_como_el_empleado`.

Purga nocturna (`purge.py`): `apps.py` cambia la tarea de la entrada `check-every-day-to-delete-hard-delete` del horario de
Plane (`plane/celery.py`) por `plane_mawesi.tasks.purge_deleted`, que prepara los datos y llama a
`plane.bgtasks.deletion_task.hard_delete`. Resuelve a mano las relaciones `DO_NOTHING` (`IssueActivity.issue`,
`IssueActivity.issue_comment` y nuestra `Worklog.issue`): si Plane suma otra, la purga se frenaría. Todo eso lo cubre
`test_purge.py::TestContratosConPlane`. Para volver a una versión anterior a la `0012` **no** se deshacen las
migraciones: la imagen anterior funciona sobre la base nueva.

Versiones de páginas (`apps.py`): la tarea `page_version_task.track_page_version` de Plane lee `page.description`, que no
existe (`description_json`), y no guardaba ninguna versión. Le agregamos esa propiedad a `Page` si Plane no la trae. Lo
cubre `test_pages.py::test_se_guarda_el_historial_de_versiones`.

Ícono de los links (`favicons.py`): pide con `plane.utils.url_security.pinned_fetch`. Lo cubre
`test_favicons.py::test_se_conecta_a_la_ip_que_reviso`.

Reglas automáticas: al asignar, el historial, la suscripción y el aviso los hace la tarea `issue_activity` de Plane
(`dependencies.notify_change`). Relaciones nuevas: esa tarea las escribe con `verb="updated"` y la otra tarea en
`old_identifier`. Contrato: `test_dependencies.py::TestAlCrearLaDependencia`.

Login con Microsoft (`plane_mawesi/auth/`): `MicrosoftOAuthProvider` hereda `plane.authentication.adapter.oauth.OauthAdapter`
(mismo contrato que `GoogleOAuthProvider`) y las vistas copian el flujo de `GoogleOauthInitiateEndpoint`/`GoogleCallbackEndpoint`
(`base_host`, `user_login`, `get_redirection_path`, `post_user_auth_workflow`, `get_safe_redirect_url`). Rutas propias
`/auth/microsoft/` y `/auth/microsoft/callback/`, antes de las de Plane. Config solo por env (`MICROSOFT_*`), sin UI en god-mode.
`Account.provider="microsoft"` no está en `PROVIDER_CHOICES` de Plane (Django no lo valida en DB). Contrato: `test_molde_oauth_para_microsoft`.

Correos (`plane_mawesi/mail/`): `own_mail()` pone `mail/templates` primero en `TEMPLATES[0]["DIRS"]`, con una plantilla del
mismo nombre por cada una de `templates/emails/` de Plane, y `EMAIL_BACKEND` pasa a `plane_mawesi.mail.backend.EmailBackend`
(SMTP de Django), que pone el asunto porque Plane lo trae escrito en cada tarea. Dependen de: los nombres de esas plantillas,
los datos que recibe cada una, el formato de `create_payload` (avisos de una tarea), que ningún `get_connection()` elija otro
backend, y los dos asuntos que Plane manda sin plantilla (exportación y correo de prueba). Idioma: `Profile.language` de quien
recibe; sin perfil, español. El asunto de los avisos de una tarea es el de Plane, para no cortar los hilos. Contrato:
`test_mail.py::TestContratoConPlane`.

Token personal en toda la API (`tokens.py`): `with_tokens()` copia `plane.urls.urlpatterns` (recorre los `URLResolver`) y
vuelve a crear con `as_view(**initkwargs)` cada vista de `/api/…` y `/api/mawesi/…` que acepta sesión, con
`authentication_classes = [TokenAuthentication, …las de Plane]` y `throttle_classes += ApiKeyRateThrottle`. No toca
`/api/instances/` ni `/api/public/`; de `/api/v1/` solo las rutas `invitations/` (para aplicarles `DENIED`). Usa `plane.api.middleware.api_authentication.APIKeyAuthentication`
(`get_api_token`, `validate_api_token`), `plane.api.rate_limit.ApiKeyRateThrottle` (deja `X-RateLimit-*` en
`request.META`; `RateLimitHeadersMiddleware` los pasa a la respuesta) y que las bases de `plane.app.views.base` usen
`BaseSessionAuthentication`. El control de dependencias trata un PATCH con token por `/api/…` como la web (solo
`/api/v1/` deja pasar a un admin con token). Contrato: `test_tokens.py::test_contrato_rutas_de_la_web_con_token`.

Rutas sin barra final (`slashes.py`, `SlashlessApiMiddleware`, insertado justo antes de `django.middleware.common.CommonMiddleware`
en `MIDDLEWARE`): en `/api/…`, si la ruta sin `/` no existe y con `/` sí, se atiende con `/` sin el 301 de APPEND_SLASH (la
fábrica de paquetes de AI_EMPLOYEES arma las rutas sin la barra y no sigue redirecciones con el token). Lo que niega el
token (`tokens.DENIED`) mira la ruta ya con la barra. Prueba: `test_slashes.py`.

Fallas de Celery en el log (`worker_log.py`): señales `task_failure` y `task_retry`, conectadas en `apps.py`. Escribe en el
logger `plane.worker` porque el `LOGGING` de Plane apaga los que no nombra (`disable_existing_loggers`). Prueba: `test_worker_log.py`.

Documentación de la API (`apidocs.py`, `views/apidocs.py`): drf-spectacular de la imagen de Plane (Plane lo apaga con
`ENABLE_DRF_SPECTACULAR`; nosotros lo sumamos a `INSTALLED_APPS` y usamos settings propios). "Quién" sale del decorador
`allow_permission` de Plane leyendo su closure (`allowed_roles`, `level`, `creator`, `model`) y de los nombres de sus
clases de permiso (`PERMISSION_TEXT`). Mientras se arma el schema se calla el logger `plane.exception` en ese hilo.
Contrato: `test_apidocs.py` (roles de `bulk-create-labels`, catálogo MAWESI al día).

Borrar archivos de una tarea (`views/attachments.py`): la ruta de la web `DELETE /api/assets/v2/…/attachments/<pk>/` va
antes que la de Plane con `AttachmentV2Endpoint` (hereda `IssueAttachmentV2Endpoint`) y deja borrar también a un Member
(Plane: Admin o quien lo subió; los archivos de ClickUp los "subió" la migración). Reusa el borrado de Plane con
`delete.__wrapped__` (el decorador usa `functools.wraps`): mismo borrado suave e historial; solo cambian los roles. La ruta
vieja `…/issue-attachments/` (borra del almacenamiento para siempre) queda como en Plane. Contrato:
`test_attachments.py::test_contrato_borrado_de_archivos_de_plane`.

Quién sigue una tarea y recibe sus correos (`subscriptions.py`): Plane suscribe a cualquiera que haga algo en la tarea
(`notification_task.notifications` hace `IssueSubscriber.objects.get_or_create(subscriber_id=actor_id)`, en celery,
sin autor). Una señal `post_save` de `IssueSubscriber` saca en el momento esas suscripciones automáticas si la persona
no es responsable, no creó la tarea, no fue mencionada y no comentó (sin contar comentarios copiados de ClickUp).
"Suscribirme" a mano y los responsables tienen autor y no se tocan. Limpieza única de lo previo:
`manage.py mawesi_prune_subscriptions --workspace <slug> [--apply]`. Los empleados AI (`agents.py`) quedan sin avisos
por correo. Contrato: `test_subscriptions.py::test_contrato_plane_suscribe_al_que_actua_con_get_or_create`.

Historial: escribimos filas `IssueActivity(field="worklog")` directamente. Los guests de un proyecto las verían en el
historial core (hoy no hay guests).

## Imágenes

| Servicio | Imagen |
|---|---|
| api, worker, beat-worker, migrator | `backend/Dockerfile`: `FROM makeplane/plane-backend:<UPSTREAM_VERSION>` + `plane_mawesi` |
| web | `web/Dockerfile`: `FROM makeplane/plane-frontend:<UPSTREAM_VERSION>` (Caddy oficial) + cliente compilado con el overlay |
| space, admin, live, proxy | oficiales, sin cambios |

## Tema MAWESI (look and feel)

- `ext/theme/gen_theme.py` (lo corre `assemble-web.sh`) genera `mawesi-theme.generated.css` desde los tokens de la
  versión de Plane que se arma: escala `--brand-*` con la paleta MAWESI (azul marino #213062 como primario en claro,
  violeta en oscuro, lavanda en tonos suaves, igual que MWSign) y `--neutral-*` de Plane con tono 290° y un poco de
  croma (valores de MWSign). Falla si Plane deja de definir `--brand-*`, `--neutral-*`, `--font-body` o `--font-heading`.
- Reglas sin `@layer`: ganan a los tokens de Plane (que están en `@layer base/theme`) sin importar el orden de carga.
- Tipografías: Hanken Grotesk (texto, vía `--font-body`) y Raleway (títulos propios, clase `font-heading`), servidas
  desde `ext/theme/fonts/` (SIL OFL 1.1, licencias incluidas). Plane no usa `font-heading`: sus títulos quedan en
  Hanken Grotesk.
- Los tokens están en `@makeplane/propel/dist/styles/variables.css` desde v1.5.
- Marco MAWESI (`ext/theme/shell.css`): `--bg-canvas` (gris de Plane, pintado por 4 contenedores) pasa a transparente y
  el `body` lleva el gradiente azul marino → violeta con brillo lavanda (estilo MWSign; versión profunda en oscuro). Una
  pantalla completa de Plane sin fondo propio queda con texto oscuro sobre el gradiente: pasaba en `/invitations/` y
  `/workspace-invitations/`, que llevan `bg-surface-1` por `text-patches.ts`. Al actualizar, mirar las pantallas nuevas.
  La barra superior redefine `--txt-*`, `--bg-layer-*`, `--bg-surface-*` y `--border-*` dentro de `.mawesi-topbar`
  (blanco y vidrio). **Trampa:** Plane dibuja los menús de la barra (workspace, usuario) DENTRO de ella; se restauran
  con `--mawesi-orig-*` (copias calculadas en `:root`) en `[role=menu|listbox|dialog]`.
- Portadas de proyecto: `assemble-web.sh` reemplaza las fotos de stock de Plane (`app/assets/cover-images/image_N.jpg`,
  29 en v1.5.3) por portadas MAWESI generadas con `tools/gen_covers.py` (deterministas, paleta MWSign). Falla
  si Plane cambia la cantidad. **Trampa:** Plane guarda en la base la URL con hash (`/assets/image_3-<hash>.jpg`), que
  cambia al reemplazar o actualizar. `web/Dockerfile` incluye `ext/caddy/covers.caddy` en el Caddy oficial (inserta
  `import` tras `root *`, con guardia y `caddy validate`) y sirve cualquier `image_N-<hash>.jpg` con la portada N
  actual. E2E `web/e2e/profile.py`: una URL con otro hash responde con la portada MAWESI.
- El proyecto de demostración que Plane crea con cada workspace nuevo usa una foto de Unsplash (viene del backend).
- Logo y nombre "Plane": sin cambios (decisión de marca pendiente).

## Límites conocidos (v1)

- Campos propios: no se cargan en el modal de **crear** tarea (se cargan después, en detalle o peek). Los stubs del
  provider del modal existen (`issue-modal/provider`) para hacerlo más adelante.
- Campos propios no salen como columnas ni filtros en las listas de Plane (requiere tocar core). Lectura en lote
  disponible por API (`…/property-values/?issue_ids=`).

## Hallazgos conocidos de Plane (no son nuestros)

- React error #418 (hidratación): 38 en la home, **idéntico** con la web oficial `v1.4.2`.
- El worker manda métricas a `telemetry.plane.so` por defecto.
- `GET .../issues/<id>/history/` **sin** `activity_type` da 500 siempre (`app/views/issue/activity.py:81-84` ordena instancias con `instance["created_at"]`). La web siempre manda `activity_type`, así que no afecta a usuarios. Nuestras filas `field="worklog"` salen con `?activity_type=issue-property`.

- Cambiar el cover del perfil da `PATCH /api/users/me/` 400 si la web se compila sin `VITE_API_BASE_URL` (mismo origen): `getFileURL` devuelve ruta relativa y `User.cover_image` es URLField. Lo tapa `overrides/helpers/cover-image.ts`.

## Interfaz de Plane que usa `ext/`

`ext/plane.ts` reexporta lo de Plane que se usa tal cual. `ext/plane-ui.tsx` adapta lo que cambió de forma en v1.5
(Plane pasó de `@plane/ui` y `@plane/propel` a `@makeplane/propel` y `@plane/blocks`). El resto de `ext/` importa todo
desde `./plane`.

| Pieza | Por qué se adapta |
|---|---|
| `Button`, `IconButton` | Los nombres de tamaño de `@makeplane/propel` miden otra cosa (`lg` pasó de 28 a 32 px): se eligen por altura. Los íconos van dentro de `Icon`, que les da el tamaño; sueltos se dibujan a 24 px |
| `Tooltip` | El de Plane solo acepta un texto de corrido; el nuestro admite título y varias líneas |
| `Input`, `TextArea` | Los de Plane no aceptan clases (alto, ancho): son `<input>` y `<textarea>` con los colores del tema |
| `ui/modal.tsx` | Sobre `@base-ui/react/dialog`, la librería de los diálogos de Plane. Escape no llega al peek |
| Selectores de estado, prioridad, personas y fecha | Son los de Plane, sin adaptar. No aceptan un botón propio: el texto va en `placeholder` y `data-mawesi` en el contenedor |

El selector de proyecto de Plane (`packages/blocks/dist/property-select`) importa `Logo` de un archivo interno, que no
pasa por el módulo virtual del logo: lo cambia una regla de `ext/text-patches.ts` (`@mawesi/logo`).

## Reglas de actualización

1. Cambiar `UPSTREAM_VERSION`. Nada más en el mismo PR, salvo los ajustes que pidan los guardias.
2. Merge **sin squash**. Escribir en el PR qué se ajustó y por qué.
3. Nunca crear migraciones en la app `db` de Plane: solo en `mawesi`.
