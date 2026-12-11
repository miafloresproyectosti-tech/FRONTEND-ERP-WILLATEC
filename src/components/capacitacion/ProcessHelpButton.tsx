import { CircleHelp, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { capacitacionService, type CapacitacionVideo } from "../../services/capacitacion.service";

interface Props {
  processKey: string;
  label?: string;
  className?: string;
}

export function ProcessHelpButton({ processKey, label = "¿Cómo funciona?", className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [videos, setVideos] = useState<CapacitacionVideo[]>([]);
  const [selected, setSelected] = useState<CapacitacionVideo | null>(null);
  const [error, setError] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (!selected) {
      setVideoUrl(null);
      return;
    }
    setVideoUrl(null);
    capacitacionService.streamBlob(selected.id).then((url) => {
      if (cancelled) URL.revokeObjectURL(url);
      else { objectUrl = url; setVideoUrl(url); }
    }).catch(() => !cancelled && setError("No se pudo preparar la reproducción del tutorial."));
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    capacitacionService.processVideos(processKey)
      .then((items) => {
        if (cancelled) return;
        setVideos(items);
        setSelected(items[0] || null);
      })
      .catch(() => !cancelled && setError("No se pudieron cargar los tutoriales disponibles."))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [open, processKey]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200 ${className}`}>
        <CircleHelp size={17} /> {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">Ayuda del proceso</p><h2 className="text-lg font-bold text-slate-900 dark:text-white">¿Cómo funciona?</h2></div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Cerrar"><X size={20} /></button>
            </div>
            <div className="min-h-0 overflow-y-auto p-5">
              {loading && <div className="py-16 text-center text-slate-500">Cargando tutoriales...</div>}
              {!loading && error && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
              {!loading && !error && videos.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500 dark:border-slate-700 dark:bg-slate-800/50">Todavía no hay un tutorial activo para este proceso.</div>}
              {!loading && !error && videos.length > 0 && (
                <div className="space-y-4">
                  {videos.length > 1 && <select value={selected?.id || ""} onChange={(event) => setSelected(videos.find((video) => video.id === Number(event.target.value)) || null)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">{videos.map((video) => <option key={video.id} value={video.id}>{video.titulo}</option>)}</select>}
                  {selected && <><div className="overflow-hidden rounded-xl bg-black">{videoUrl ? <video key={selected.id} className="max-h-[55vh] w-full" controls preload="metadata" src={videoUrl} /> : <div className="flex h-48 items-center justify-center text-sm text-slate-300">Preparando video...</div>}</div><h3 className="text-xl font-bold text-slate-900 dark:text-white">{selected.titulo}</h3><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{selected.descripcion}</p><span className="inline-flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300"><Play size={15} /> Tutorial del proceso</span></>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
