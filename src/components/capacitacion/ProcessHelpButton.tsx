import { BookOpen, CircleHelp, LoaderCircle, Play, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { capacitacionService, type CapacitacionVideo } from "../../services/capacitacion.service";
import { TutorialCover } from "./TutorialCover";

interface Props {
  processKey: string;
  additionalProcessKey?: string;
  label?: string;
  className?: string;
}

export function ProcessHelpButton({ processKey, additionalProcessKey, label = "¿Cómo funciona?", className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [videos, setVideos] = useState<CapacitacionVideo[]>([]);
  const [selected, setSelected] = useState<CapacitacionVideo | null>(null);
  const [error, setError] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState("");
  const titleId = useId();

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (!open || !selected) {
      setVideoUrl(null);
      return;
    }
    setVideoUrl(null);
    setVideoError("");
    capacitacionService.streamBlob(selected.id, selected.video_mime).then(({ url }) => {
      if (cancelled) URL.revokeObjectURL(url);
      else { objectUrl = url; setVideoUrl(url); }
    }).catch(() => !cancelled && setVideoError("No se pudo preparar la reproducción del tutorial."));
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [open, selected]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const keys = additionalProcessKey ? [processKey, additionalProcessKey] : [processKey];
    Promise.allSettled(keys.map((key) => capacitacionService.processVideos(key)))
      .then((results) => {
        if (cancelled) return;
        const items = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
        if (!items.length && results.every((result) => result.status === "rejected")) {
          throw new Error("No se pudieron cargar los tutoriales disponibles.");
        }
        setVideos(items);
        setSelected(items[0] || null);
      })
      .catch(() => !cancelled && setError("No se pudieron cargar los tutoriales disponibles."))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [open, processKey, additionalProcessKey]);

  return (
    <>
      <button type="button" onClick={() => { setSelected(null); setLoading(true); setOpen(true); }} className={`inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200 ${className}`}>
        <CircleHelp size={17} /> {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
          <div className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-lg bg-white shadow-2xl dark:bg-slate-900 ${videos.length > 1 && !loading ? "max-w-5xl" : "max-w-3xl"}`}>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200"><BookOpen size={20} /></span>
                <div className="min-w-0 break-words"><p className="text-xs font-medium text-blue-700 dark:text-blue-300">Centro de capacitación</p><h2 id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">{selected?.modulo || "¿Cómo funciona?"}</h2></div>
              </div>
              <button autoFocus type="button" onClick={() => setOpen(false)} className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Cerrar" aria-label="Cerrar"><X size={20} /></button>
            </div>
            <div className="min-h-0 overflow-y-auto p-5">
              {loading && <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle size={17} className="animate-spin" /> Cargando tutoriales...</div>}
              {!loading && error && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
              {!loading && !error && videos.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500 dark:border-slate-700 dark:bg-slate-800/50">Todavía no hay un tutorial activo para este proceso.</div>}
              {!loading && !error && videos.length > 0 && (
                <div className={`grid gap-5 ${videos.length > 1 ? "md:grid-cols-[minmax(0,1fr)_14rem]" : ""}`}>
                  {selected && <section className="min-w-0">
                    <div className="relative grid aspect-video max-h-[52dvh] overflow-hidden rounded-lg bg-slate-950">
                      {videoUrl && !videoError ? (
                        <video key={videoUrl} className="absolute inset-0 size-full object-contain" controls playsInline preload="metadata" src={videoUrl} onError={() => setVideoError("No se pudo reproducir este tutorial.")} />
                      ) : (
                        <>
                          <TutorialCover key={selected.id} id={selected.id} />
                          <div className="absolute inset-0 bg-slate-950/65" />
                          <div role={videoError ? "alert" : "status"} className="relative flex items-center justify-center gap-2 px-4 text-center text-sm text-white">
                            {!videoError && <LoaderCircle size={18} className="shrink-0 animate-spin" />}
                            {videoError || "Preparando video..."}
                          </div>
                        </>
                      )}
                    </div>
                    <h3 className="mt-4 break-words text-lg font-semibold text-slate-900 dark:text-white">{selected.titulo}</h3>
                    {selected.descripcion && <p className="mt-1 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">{selected.descripcion}</p>}
                  </section>}
                  {videos.length > 1 && <section className="min-w-0 border-t border-slate-200 pt-4 dark:border-slate-700 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                    <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Tutoriales <span className="ml-1 font-normal text-slate-500">{videos.length}</span></h3>
                    <ul className="space-y-1 md:max-h-[52dvh] md:overflow-y-auto">
                      {videos.map((video) => {
                        const active = selected?.id === video.id;
                        return <li key={video.id}>
                          <button type="button" aria-pressed={active} onClick={() => { if (!active) { setVideoUrl(null); setVideoError(""); setSelected(video); } }} className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm ${active ? "border-blue-200 bg-blue-50 font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200" : "border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
                            <Play size={15} className="shrink-0" /><span className="min-w-0 break-words">{video.titulo}</span>
                          </button>
                        </li>;
                      })}
                    </ul>
                  </section>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
