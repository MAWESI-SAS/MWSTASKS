/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El texto de un comentario. Plane usa un editor entero para cada uno, aunque no se vea, y con decenas el navegador se
 * frena. Aquí el editor se carga cuando el comentario está cerca de verse; antes va su texto sin formato, para que la
 * búsqueda del navegador lo encuentre y la barra de desplazamiento tenga un largo parecido. Una vez cargado, se queda.
 *
 * El enlace a un comentario (#comment-<id>): Plane desplaza una sola vez, y los editores que se cargan en el camino corren
 * el destino. Por eso ese comentario se carga de entrada y se mantiene a la vista hasta que la página se queda quieta.
 */
import { forwardRef, useEffect, useRef, useState } from "react";
import type { ComponentProps, ComponentRef } from "react";
import { LiteTextEditor } from "../waiting/plane";

/** Cuánto antes de verse se carga, en píxeles. */
const AHEAD = 700;
const BLOCK_END = /<\/(?:p|h[1-6]|li|tr|pre|blockquote)>|<br\b[^>]*>/gi;

// El documento de DOMParser está inerte: no corre código ni pide imágenes. Y de él sale solo texto.
const textOf = (html: string) => (new DOMParser().parseFromString(html.replace(BLOCK_END, "$&\n"), "text/html").body.textContent ?? "").trim();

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
  const anchor = `comment-${props.id}`; // lo pone Plane en la caja de este texto
  const [near, setNear] = useState(() => isLinked(anchor));
  const box = useRef<HTMLParagraphElement>(null);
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
  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), {
      root: scrollerOf(box.current),
      rootMargin: `${AHEAD}px 0px`,
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near]);
  if (near) return <LiteTextEditor {...props} ref={ref} />;
  return (
    <p ref={box} className="min-h-5 text-body-xs-regular break-words whitespace-pre-line" data-mawesi="comment-text">
      {textOf(props.initialValue ?? "")}
    </p>
  );
});
