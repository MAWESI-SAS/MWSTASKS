/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Se inyecta al inicio de app/entry.client.tsx (plugin de vite.ext.config.ts).
 */
import "./theme/fonts.css";
import "./theme/mawesi-theme.generated.css";
import "./theme/shell.css";
import "./folders/tree.css";
import "./board/card-style.css";
import "./ui/face.css";
import "./detail/agent-strip.css";
// Antes que nada dibuje: elige el diseño (y sus estilos solo valen con el nuevo prendido).
import "./design/mode";
import "./design/design.css";
import { registerDependencies } from "./dependencies/register";
import { tNow } from "./i18n";
import { registerLocale } from "./locale";
import { registerNav, registerProjectSettings, registerWaitingNav, registerWikiNav, registerWorkloadNav, registerWorkspaceSettings } from "./nav";

registerLocale();
registerWaitingNav();
registerNav();
registerWikiNav();
registerWorkloadNav();
registerProjectSettings();
registerWorkspaceSettings();
// El motivo del bloqueo viene del servidor; acá va solo el título.
registerDependencies(() => tNow("dependencies.blocked_title"));
(globalThis as Record<string, unknown>).__MAWESI_EXT__ = "MAWESI-REGISTER-OK";
