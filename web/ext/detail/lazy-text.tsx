/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El texto de un comentario. Plane usa un editor entero para cada uno, aunque no se vea, y cada editor que se cierra obliga a
 * calcular de nuevo los estilos de toda la lista: con 147 comentarios, cambiar de pestaña congelaba el navegador por
 * segundos. Por eso:
 * - El editor se carga cuando el comentario está cerca de verse y se cierra cuando queda lejos. Si no está cargado va su
 *   texto sin formato, para que la búsqueda del navegador lo encuentre.
 * - El navegador no dibuja las tarjetas que están lejos (content-visibility).
 * - El enlace a un comentario (#comment-<id>): Plane desplaza una sola vez, y los editores que se cargan en el camino corren
 *   el destino. Ese comentario se carga de entrada y se mantiene a la vista hasta que la página se queda quieta.
 */
import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, ComponentRef } from "react";
import { LiteTextEditor } from "../waiting/plane";

/** A cuántos píxeles de verse se carga, y a cuántos se cierra. */
const AHEAD = 700;
const FAR = 3000;
const BLOCK_END = /<\/(?:p|h[1-6]|li|tr|pre|blockquote)>|<br\b[^>]*>/gi;

// El documento de DOMParser está inerte: no corre código ni pide imágenes. Y de él sale solo texto.
const textOf = (html: string) => (new DOMParser().parseFromString(html.replace(BLOCK_END, "$&\n"), "text/html").body.textContent ?? "").trim();

/** El alto que tendrá la tarjeta, a ojo, para que la barra de desplazamiento no salte: 90 letras por renglón. */
const heightOf = (text: string) => 90 + 22 * text.split("\n").reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / 90)), 0);

/** Lo que desplaza a `el`. El margen del observador solo cuenta si su raíz es esa caja, y no la ventana. */
const scrollerOf = (el: HTMLElement) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return box;
};

const isLinked = (id: string) => window.location.hash.slice(1).split(/[,\s|;]+/).includes(id);

/** Deja `el` a la vista hasta que no se mueva por 2 s, o hasta que la persona haga algo. Devuelve cómo cortarlo. */
const keepInView = (el: HTMLElement) => {
  const acts = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  let still = 0;
  let last = NaN;
  const check = () => {
    const { top } = el.getBoundingClientRect();
    const settled = (top > 0 && top < window.innerHeight * 0.7) || top === last; // igual: la página ya no puede subir más
    last = top;
    if (settled) return void (++still > 10 && stop());
    still = 0;
    el.scrollIntoView({ block: "start" });
  };
  const timer = window.setInterval(check, 200);
  const stop = () => {
    window.clearInterval(timer);
    acts.forEach((name) => window.removeEventListener(name, stop, true));
  };
  acts.forEach((name) => window.addEventListener(name, stop, { capture: true, passive: true }));
  el.style.scrollMarginTop = "6rem";
  check();
  return stop;
};

export const LazyText = forwardRef<ComponentRef<typeof LiteTextEditor>, ComponentProps<typeof LiteTextEditor>>(function LazyText(props, ref) {
  const { id, initialValue } = props;
  const anchor = `comment-${id}`; // la caja de este texto; la tarjeta entera lleva el id solo. Los dos los pone Plane
  const [near, setNear] = useState(() => isLinked(anchor));
  const loaded = useRef(near);
  loaded.current = near;
  const height = useRef<number | undefined>(undefined);
  const text = useMemo(() => textOf(initialValue ?? ""), [initialValue]);

  // Se saca al editar el comentario (Plane cambia este texto por su formulario): recortaría la lista de menciones.
  useLayoutEffect(() => {
    const card = document.getElementById(id);
    if (!card) return;
    Object.assign(card.style, { contentVisibility: "auto", containIntrinsicSize: `auto none auto ${heightOf(text)}px`, overflowClipMargin: "4px" });
    return () => void Object.assign(card.style, { contentVisibility: "", containIntrinsicSize: "", overflowClipMargin: "" });
  }, [id, text]);

  useEffect(() => {
    const card = document.getElementById(id);
    if (!card) return setNear(true);
    const root = scrollerOf(card);
    const watch = (margin: number, act: (inside: boolean) => void) => {
      const observer = new IntersectionObserver((entries) => act(entries[entries.length - 1].isIntersecting), { root, rootMargin: `${margin}px 0px` });
      observer.observe(card);
      return observer;
    };
    const load = watch(AHEAD, (inside) => inside && setNear(true));
    // Sin caja que desplace (una tarea corta) el margen no cuenta, y se cerraría justo al dejar de verse.
    const drop = root && watch(FAR, (inside) => {
      if (inside || !loaded.current) return; // al empezar avisa por todos, también por los que no tienen editor
      height.current = document.getElementById(anchor)?.offsetHeight;
      setNear(false);
    });
    return () => {
      load.disconnect();
      drop?.disconnect();
    };
  }, [id, anchor]);

  useEffect(() => {
    let stop: (() => void) | undefined;
    const follow = () => {
      stop?.();
      const el = isLinked(anchor) ? document.getElementById(anchor) : null;
      if (!el) return;
      setNear(true);
      stop = keepInView(el);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => {
      stop?.();
      window.removeEventListener("hashchange", follow);
    };
  }, [anchor]);

  if (near) return <LiteTextEditor {...props} ref={ref} />;
  return (
    <p className="min-h-5 text-body-xs-regular break-words whitespace-pre-line" style={{ minHeight: height.current }} data-mawesi="comment-text">
      {text}
    </p>
  );
});
