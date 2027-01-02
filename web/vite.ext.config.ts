/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Config de Vite de Plane MAWESI. Importa la config OFICIAL de apps/web y le suma un plugin que:
 *  1. Reemplaza módulos de Plane por envoltorios de ext/ (tabla en ext/replacements.ts).
 *  2. Deja importar el original con el prefijo "@upstream/…".
 *  3. Inyecta ext/register.ts en app/entry.client.tsx.
 * Las rutas NO pasan por aquí: React Router carga app/routes.ts sin los plugins de Vite. Por eso
 * scripts/assemble-web.sh aplica el único parche a Plane (app/routes/extended.ts, ver FORK.md).
 * Si una clave no existe en Plane o ningún módulo la importa, el build FALLA (las actualizaciones
 * rotas avisan en CI, nunca en producción).
 */
import fs from "node:fs";
import path from "node:path";
import { defineConfig, mergeConfig, type Plugin } from "vite";
import upstreamConfig from "./vite.config";
import { REPLACEMENTS } from "./ext/replacements";
import { LOCALE_FILE, LOCALE_RULE, TEXT_PATCHES } from "./ext/text-patches";
import { iconsShim } from "./ext/brand/icons-shim";

const WEB = __dirname;
const EXT = path.join(WEB, "ext");
const EXTS = [".tsx", ".ts", "/index.tsx", "/index.ts"];
const REPO = path.resolve(WEB, "../..");
/** Módulo de íconos de Plane donde viven PlaneLogo/PlaneLockup. */
const ICON_SOURCE = "@plane/blocks/icons";
const ICONS_PREFIX = "\0mawesi:icons:";
/** `Logo` de proyectos, vistas y páginas: se pisa para dibujar el logo con imagen propia (ext/projects/logo.tsx). */
const LOGO_SOURCE = "@plane/blocks/emoji-icon-picker";
/** El mismo logo para código de Plane que no pasa por LOGO_SOURCE (ver text-patches.ts). */
const LOGO_ALIAS = "@mawesi/logo";
const LOGO_FILE = path.join(EXT, "projects/logo.tsx");
/** Lo que importan los archivos de Plane que parcha text-patches.ts. */
const ALIASES: Record<string, string> = {
  [LOGO_ALIAS]: LOGO_FILE,
  "@mawesi/plane-texts": path.join(EXT, "plane-texts.ts"), // traductor de textos fijos
  "@mawesi/plane-activity": path.join(EXT, "plane-activity.ts"), // frases del historial y de los avisos
  "@mawesi/detail": path.join(EXT, "detail/plane-hooks.ts"), // detalle de la tarea
  "@mawesi/comment-text": path.join(EXT, "detail/lazy-text.tsx"), // comentarios que se cargan al acercarse
  "@mawesi/design": path.join(EXT, "design/plane-hooks.tsx"), // banda de la tarea del diseño nuevo
};
const LOGO_PREFIX = "\0mawesi:logo:";

/** Aplica reemplazos y devuelve [código, cuántos reemplazos hizo cada regla]. */
const applyRules = (code: string, rules: Array<[string | RegExp, string]>): [string, number[]] => {
  const counts: number[] = [];
  for (const [from, to] of rules) {
    if (typeof from === "string") {
      const n = code.split(from).length - 1;
      counts.push(n);
      code = code.split(from).join(to);
    } else {
      const re = new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g");
      counts.push((code.match(re) ?? []).length);
      code = code.replace(re, to);
    }
  }
  return [code, counts];
};

const findUpstream = (key: string): string[] =>
  EXTS.map((e) => path.join(WEB, key + e)).filter((p) => fs.existsSync(p));

const keyOf = (id: string): string | null => {
  const file = id.split("?")[0];
  if (!file.startsWith(WEB + path.sep)) return null;
  const rel = path.relative(WEB, file).replace(/\\/g, "/").replace(/(\/index)?\.(tsx|ts)$/, "");
  return rel.startsWith("ext/") ? null : rel;
};

function mawesiOverlay(): Plugin {
  const targets = new Map<string, string>(); // archivo original -> envoltorio
  const hits = new Set<string>();
  const patched = new Set<string>(); // TEXT_PATCHES aplicados (por `file`)
  const localeHits = new Map<string, number>(); // reemplazos de marca por idioma
  let realIcons = ""; // archivo real de ICON_SOURCE
  let realLogo = ""; // archivo real de LOGO_SOURCE
  let logoHit = false;
  return {
    name: "mawesi-overlay",
    enforce: "pre",
    buildStart() {
      const repeated = TEXT_PATCHES.map((p) => p.file).filter((f, i, all) => all.indexOf(f) !== i);
      if (repeated.length) this.error(`[mawesi] text-patches.ts: archivo repetido, la segunda entrada no se aplicaría: ${repeated.join(", ")}`);
      for (const [key, wrapper] of Object.entries(REPLACEMENTS)) {
        const found = findUpstream(key);
        if (found.length !== 1) this.error(`[mawesi] La clave "${key}" resuelve a ${found.length} archivos en Plane: ${found.join(", ") || "ninguno"}`);
        targets.set(found[0], path.join(EXT, wrapper));
      }
    },
    async resolveId(source, importer, options) {
      // Íconos de Plane: módulo virtual que pisa solo los logos de marca.
      if (source === ICON_SOURCE && !importer?.startsWith(ICONS_PREFIX)) {
        const r = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (!r) return null;
        realIcons = r.id;
        return ICONS_PREFIX + source;
      }
      // Logo: módulo virtual que reexporta todo y pisa solo `Logo`. ext/ (y el propio módulo) llegan al original.
      if (source === LOGO_SOURCE && !importer?.startsWith(LOGO_PREFIX) && !importer?.startsWith(EXT + path.sep)) {
        const r = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (!r) return null;
        realLogo = r.id;
        logoHit = true;
        return LOGO_PREFIX + source;
      }
      if (ALIASES[source]) return ALIASES[source];
      if (source.startsWith("@upstream/")) {
        const found = findUpstream(source.slice("@upstream/".length));
        if (found.length !== 1) this.error(`[mawesi] "${source}" no existe en Plane`);
        return found[0];
      }
      if (importer && importer.startsWith(EXT + path.sep)) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!r) return null;
      const file = r.id.split("?")[0];
      const wrapper = targets.get(file);
      if (wrapper) {
        hits.add(file);
        return wrapper;
      }
      return null;
    },
    load(id) {
      if (id.startsWith(LOGO_PREFIX)) {
        return `export * from ${JSON.stringify(realLogo)};\nexport { Logo } from ${JSON.stringify(LOGO_FILE)};\n`;
      }
      if (id.startsWith(ICONS_PREFIX)) {
        return iconsShim(realIcons, path.join(EXT, "brand/logos.tsx"));
      }
      return null;
    },
    transform(code, id) {
      const file = id.split("?")[0];
      const rel = path.relative(REPO, file).replace(/\\/g, "/");
      const patch = TEXT_PATCHES.find((p) => rel === p.file);
      if (patch) {
        const [out, counts] = applyRules(code, patch.rules);
        const missing = counts.flatMap((n, i) => (n === 0 ? [String(patch.rules[i][0])] : []));
        if (missing.length) this.error(`[mawesi] ${patch.file}: Plane cambió el texto, no se encontró ${missing.join(" | ")}`);
        patched.add(patch.file);
        return { code: out, map: null };
      }
      const lang = file.match(LOCALE_FILE)?.[1];
      if (lang) {
        const [out, [n]] = applyRules(code, [LOCALE_RULE]);
        localeHits.set(lang, (localeHits.get(lang) ?? 0) + n);
        return { code: out, map: null };
      }
      if (id.split("?")[0] === path.join(WEB, "app/entry.client.tsx")) {
        return { code: `import ${JSON.stringify(path.join(EXT, "register"))};\n${code}`, map: null };
      }
      return null;
    },
    buildEnd(err) {
      // React Router compila cliente y servidor (modo SPA); solo el cliente monta los componentes.
      if (err || this.environment?.name !== "client") return;
      if (!logoHit) this.error(`[mawesi] Plane ya no importa ${LOGO_SOURCE}: el logo con imagen dejaría de verse`);
      const unused = [...targets.keys()].filter((f) => !hits.has(f));
      if (unused.length) this.error(`[mawesi] Plane ya no importa: ${unused.map((f) => keyOf(f)).join(", ")}`);
      const notPatched = TEXT_PATCHES.filter((p) => !patched.has(p.file)).map((p) => p.file);
      if (notPatched.length) this.error(`[mawesi] Reemplazos de marca sin aplicar (archivo no compilado o movido): ${notPatched.join(", ")}`);
      for (const lang of ["en", "es"]) {
        if (!localeHits.get(lang)) this.error(`[mawesi] No se reemplazó "Plane" en las traducciones ${lang}: revisar LOCALE_FILE`);
      }
      if (!realIcons) this.error(`[mawesi] Nadie importó ${ICON_SOURCE}: revisar el reemplazo de logos`);
    },
  };
}

export default defineConfig((env) =>
  mergeConfig(
    typeof upstreamConfig === "function" ? upstreamConfig(env) : upstreamConfig,
    { plugins: [mawesiOverlay()] }
  )
);
