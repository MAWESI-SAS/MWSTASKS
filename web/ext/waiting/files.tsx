/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * La prueba de lo entregado, a la vista: la imagen o el PDF más nuevo de la tarea. Uno solo abierto a la vez; los demás se
 * eligen por su nombre.
 */
import { useEffect, useState } from "react";
import useSWR from "swr";
import { isImage, isPdf } from "../detail/attachments";
import { useT } from "../i18n";
import { getFileURL, useTranslation } from "../plane";
import { Download } from "../ui/icons";
import { ImageModal } from "../ui/image-modal";
import { ago } from "./logic";
import { waitingService } from "./service";
import type { TAttached, TItem } from "./service";

/** Más pesado que esto no se trae solo: se ofrece descargarlo. */
const MAX_BYTES = 25_000_000;
const canShow = (f: TAttached) => f.size <= MAX_BYTES && (isImage(f) || (isPdf(f) && navigator.pdfViewerEnabled !== false));
const urlOf = (f: TAttached) => getFileURL(f.asset_url) ?? "";

const Picture = ({ file, onBroken }: { file: TAttached; onBroken: () => void }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { name } = file.attributes;
  return (
    <>
      <button type="button" className="mw-turn-shot" aria-label={t("waiting.enlarge").replace("{name}", name)} onClick={() => setOpen(true)}>
        <img src={urlOf(file)} alt="" decoding="async" onError={onBroken} />
      </button>
      <ImageModal isOpen={open} onClose={() => setOpen(false)} name={name} url={urlOf(file)} />
    </>
  );
};

/**
 * Plane manda todo PDF como descarga y un iframe con su dirección lo bajaría. Se trae con los permisos de siempre y se le
 * pone el tipo a mano: aunque el archivo sea otra cosa con nombre de PDF, el navegador nunca lo abre como página.
 */
const Pdf = ({ file, onBroken }: { file: TAttached; onBroken: () => void }) => {
  const [src, setSrc] = useState("");
  const from = urlOf(file);
  useEffect(() => {
    const stop = new AbortController();
    let made = "";
    const load = async () => {
      const r = await fetch(from, { credentials: "include", signal: stop.signal });
      if (!r.ok) throw new Error(String(r.status));
      const bytes = await r.arrayBuffer();
      if (stop.signal.aborted) return;
      made = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      setSrc(made);
    };
    load().catch(() => !stop.signal.aborted && onBroken());
    return () => {
      stop.abort();
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onBroken cambia en cada dibujo; el archivo no
  }, [from]);
  return src ? <iframe className="mw-turn-pdf" src={`${src}#navpanes=0&view=FitH`} title={file.attributes.name} /> : <div className="mw-turn-pdf" aria-busy="true" />;
};

export const Files = ({ ws, item }: { ws: string; item: TItem }) => {
  const t = useT();
  const { currentLocale } = useTranslation();
  const [picked, setPicked] = useState("");
  const [broken, setBroken] = useState<string[]>([]);
  const { data, error, mutate } = useSWR(["mawesi-waiting-files", item.id], () => waitingService.files(ws, item), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  if (error && !data)
    return (
      <p className="mw-turn-files" role="alert">
        {t("waiting.files_error")}{" "}
        <button type="button" className="mw-turn-link" onClick={() => void mutate()}>
          {t("settings.retry")}
        </button>
      </p>
    );
  const file = data?.find((f) => f.id === picked) ?? data?.find(canShow) ?? data?.[0];
  if (!data || !file) return null;

  const { name } = file.attributes;
  const fail = () => setBroken((b) => [...b, file.id]);
  const shown = canShow(file) && !broken.includes(file.id);
  return (
    <section className="mw-turn-files" aria-label={t("waiting.files")} data-mawesi="waiting-files">
      {data.length > 1 && (
        <ul>
          {data.map((f) => (
            <li key={f.id}>
              <button type="button" aria-pressed={f.id === file.id} onClick={() => setPicked(f.id)}>
                {f.attributes.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <figure>
        {shown && (isImage(file) ? <Picture key={file.id} file={file} onBroken={fail} /> : <Pdf key={file.id} file={file} onBroken={fail} />)}
        {!shown && <p className="mw-turn-quiet">{t("waiting.file_hidden")}</p>}
        <figcaption>
          <b title={name}>{name}</b>
          <time dateTime={file.created_at}>{ago(file.created_at, currentLocale)}</time>
          <a href={urlOf(file)} target="_blank" rel="noopener noreferrer">
            <Download />
            {t("detail.download")}
          </a>
        </figcaption>
      </figure>
    </section>
  );
};
