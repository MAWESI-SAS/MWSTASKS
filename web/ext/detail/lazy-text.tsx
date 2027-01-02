/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * El texto de un comentario. Plane usa un editor entero para cada uno, aunque no se vea, y con decenas el navegador se
 * frena. Aquí el editor se carga cuando el comentario está cerca de verse; antes va su texto sin formato, para que la
 * búsqueda del navegador lo encuentre y la barra de desplazamiento tenga un largo parecido. Una vez cargado, se queda.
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

export const LazyText = forwardRef<ComponentRef<typeof LiteTextEditor>, ComponentProps<typeof LiteTextEditor>>(function LazyText(props, ref) {
  const [near, setNear] = useState(false);
  const box = useRef<HTMLParagraphElement>(null);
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
