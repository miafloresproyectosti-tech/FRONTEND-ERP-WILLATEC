import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import { useAuth } from "../AuthContext";
import { ProcessHelpButton } from "../components/capacitacion/ProcessHelpButton";
import { TutorialCover } from "../components/capacitacion/TutorialCover";
import {
  capacitacionProcessLabels,
  capacitacionService,
  type CapacitacionProceso,
  type CapacitacionVideo,
} from "../services/capacitacion.service";

const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString("es-PE", { dateStyle: "medium" })
    : "Sin fecha";
const emptyForm = {
  titulo: "",
  descripcion: "",
  modulo: "",
  proceso_key: "",
  activo: true,
  video: null as File | null,
};
const processLabel = (key: string) => capacitacionProcessLabels[key] || key;

export default function Capacitacion() {
  const { hasPermission } = useAuth();
  const [videos, setVideos] = useState<CapacitacionVideo[]>([]);
  const [processes, setProcesses] = useState<CapacitacionProceso[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [processFilter, setProcessFilter] = useState("");
  const [editing, setEditing] = useState<CapacitacionVideo | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [playing, setPlaying] = useState<CapacitacionVideo | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [formError, setFormError] = useState("");
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [videoResponse, processResponse] = await Promise.all([
        capacitacionService.list(),
        capacitacionService.processes(),
      ]);
      const list = Array.isArray(videoResponse)
        ? videoResponse
        : videoResponse.data || [];
      setVideos(list);
      setProcesses(Array.isArray(processResponse) ? processResponse : []);
    } catch {
      setError(
        "No se pudo cargar el Centro de Capacitación. Verifica la conexión con el servidor.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const modules = useMemo(
    () =>
      Array.from(
        new Set(processes.map((process) => process.modulo).filter(Boolean)),
      ),
    [processes],
  );
  const filtered = useMemo(
    () =>
      videos.filter((video) => {
        const text = `${video.titulo} ${video.descripcion}`.toLowerCase();
        return (
          (!search || text.includes(search.toLowerCase())) &&
          (!moduleFilter || video.modulo === moduleFilter) &&
          (!processFilter || video.proceso_key === processFilter)
        );
      }),
    [videos, search, moduleFilter, processFilter],
  );
  const availableProcesses = processes.filter(
    (process) => !moduleFilter || process.modulo === moduleFilter,
  );
  const canCreate = hasPermission("capacitacion.crear");
  const canEdit = hasPermission("capacitacion.editar");
  const canDelete = hasPermission("capacitacion.eliminar");

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setProgress(0);
    setFormOpen(true);
  };
  const openEdit = (video: CapacitacionVideo) => {
    setEditing(video);
    setForm({
      titulo: video.titulo,
      descripcion: video.descripcion,
      modulo: video.modulo,
      proceso_key: video.proceso_key,
      activo: video.activo,
      video: null,
    });
    setFormError("");
    setProgress(0);
    setFormOpen(true);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (
      !form.titulo.trim() ||
      !form.descripcion.trim() ||
      !form.modulo ||
      !form.proceso_key ||
      (!editing && !form.video)
    ) {
      setFormError("Completa los campos obligatorios y selecciona un video.");
      return;
    }
    if (
      form.video &&
      !["video/webm", "video/mp4", "video/quicktime"].includes(form.video.type)
    ) {
      setFormError("El video debe estar en formato WebM (recomendado) o MP4.");
      return;
    }
    setSaving(true);
    setProgress(0);
    try {
      await capacitacionService.save(
        editing?.id || null,
        {
          ...form,
          titulo: form.titulo.trim(),
          descripcion: form.descripcion.trim(),
        },
        setProgress,
      );
      setEditing(null);
      setFormOpen(false);
      await load();
    } catch (error: unknown) {
      const responseMessage = (error as { response?: { data?: { message?: string } } })
        .response?.data?.message;
      setFormError(
        responseMessage ||
        "No se pudo guardar el tutorial. Revisa el formato y el límite de tamaño del servidor.",
      );
    } finally {
      setSaving(false);
    }
  };
  const remove = async (video: CapacitacionVideo) => {
    if (!window.confirm(`¿Eliminar el tutorial “${video.titulo}”?`)) return;
    try {
      await capacitacionService.remove(video.id);
      await load();
    } catch {
      setError("No se pudo eliminar el tutorial.");
    }
  };
  useEffect(() => {
    setPlaybackError("");
    if (!playing) {
      setPlayingUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setPlayingUrl(null);
    capacitacionService
      .streamBlob(playing.id, playing.video_mime)
      .then(({ url }) => {
        if (cancelled) URL.revokeObjectURL(url);
        else {
          objectUrl = url;
          setPlayingUrl(url);
        }
      })
      .catch(
        () =>
          !cancelled &&
          setPlaybackError("No se pudo preparar la reproducción del tutorial."),
      );
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [playing]);

  return (
    <section className="min-h-full bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-white sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
              <BookOpen size={24} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">
                Centro de Capacitación
              </p>
              <h1 className="mt-1 text-2xl font-bold">
                Aprende los procesos del ERP
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Tutoriales breves para trabajar con claridad y autonomía.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ProcessHelpButton moduleName="Centro de Capacitación" />
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} /> Nuevo tutorial
              </button>
            )}
          </div>
        </header>
        <div className="grid gap-3 md:grid-cols-[1fr_220px_240px]">
          <label className="relative block">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por título o descripción"
              className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <select
            value={moduleFilter}
            onChange={(event) => {
              setModuleFilter(event.target.value);
              setProcessFilter("");
            }}
            className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todos los módulos</option>
            {modules.map((module) => (
              <option key={module}>{module}</option>
            ))}
          </select>
          <select
            value={processFilter}
            onChange={(event) => setProcessFilter(event.target.value)}
            className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todos los procesos</option>
            {availableProcesses.map((process) => (
              <option key={process.key} value={process.key}>
                {process.label}
              </option>
            ))}
          </select>
        </div>
        {error && (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="font-semibold underline"
            >
              Reintentar
            </button>
          </div>
        )}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-56 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <BookOpen className="mx-auto text-slate-400" size={34} />
            <h2 className="mt-3 text-lg font-bold">
              No hay tutoriales para mostrar
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Prueba con otros filtros o registra el primer tutorial.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((video) => (
              <article
                key={video.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setPlaying(video);
                  }}
                  className="relative flex h-32 w-full items-center justify-center overflow-hidden bg-slate-900 text-white"
                >
                  <TutorialCover key={`${video.id}-${video.updated_at}`} id={video.id} />
                  <div className="absolute inset-0 bg-slate-950/45" />
                  <div className="relative flex flex-col items-center gap-2">
                    <BookOpen size={26} />
                    <span className="text-xs font-semibold tracking-wide text-slate-200">
                      Video tutorial
                    </span>
                    <Play size={28} />
                  </div>
                </button>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold">{video.titulo}</h2>
                      <p className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
                        {video.descripcion}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${video.activo ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {video.activo ? "Activo" : "Inactivo"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      {video.modulo}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {processLabel(video.proceso_key)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-400 dark:border-slate-800">
                    <span>Actualizado {formatDate(video.updated_at)}</span>
                    {(canEdit || canDelete) && (
                      <div className="flex gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(video)}
                            className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                            title="Editar"
                          >
                            <Edit3 size={16} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void remove(video)}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                            title="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      {playing && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-700">
              <h2 className="font-bold">{playing.titulo}</h2>
              <button type="button" onClick={() => setPlaying(null)}>
                <X />
              </button>
            </div>
            {playingUrl ? (
              <video
                className="max-h-[70vh] w-full bg-black"
                controls
                autoPlay
                preload="metadata"
                src={playingUrl}
                onError={(event) => {
                  const code = event.currentTarget.error?.code;
                  setPlaybackError(`El reproductor no pudo abrir el video${code ? ` (error ${code})` : ""}.`);
                }}
              />
            ) : !playbackError ? (
              <div className="flex h-56 items-center justify-center bg-black text-sm text-white">
                Preparando video...
              </div>
            ) : null}
            {playbackError && (
              <div className="border-t border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {playbackError}
                {playingUrl && (
                  <a className="ml-2 underline" href={playingUrl} download>
                    Descargar video recibido
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <VideoFormWithFilename
        open={formOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        processes={processes}
        saving={saving}
        progress={progress}
        error={formError}
        onClose={() => {
          setEditing(null);
          setFormOpen(false);
          setForm(emptyForm);
          setFormError("");
        }}
        onSubmit={submit}
      />
    </section>
  );
}

function VideoFormWithFilename({
  open,
  editing,
  form,
  setForm,
  processes,
  saving,
  progress,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: CapacitacionVideo | null;
  form: typeof emptyForm;
  setForm: Dispatch<SetStateAction<typeof emptyForm>>;
  processes: CapacitacionProceso[];
  saving: boolean;
  progress: number;
  error: string;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  if (!open) return null;
  const modules = Array.from(
    new Set(processes.map((process) => process.modulo)),
  );
  const filteredProcesses = processes.filter(
    (process) => !form.modulo || process.modulo === form.modulo,
  );
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4">
      <form
        onSubmit={onSubmit}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-700">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">
              Gestión de tutoriales
            </p>
            <h2 className="text-xl font-bold">
              {editing ? "Editar tutorial" : "Nuevo tutorial"}
            </h2>
          </div>
          <button type="button" onClick={onClose} title="Cerrar">
            <X />
          </button>
        </div>
        <div className="grid gap-4 overflow-y-auto p-5">
          <label className="text-sm font-semibold">
            Título
            <input
              required
              value={form.titulo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  titulo: event.target.value,
                }))
              }
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm font-semibold">
            Descripción
            <textarea
              required
              value={form.descripcion}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  descripcion: event.target.value,
                }))
              }
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Módulo
              <select
                required
                value={form.modulo}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    modulo: event.target.value,
                    proceso_key: "",
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Seleccionar</option>
                {modules.map((module) => (
                  <option key={module}>{module}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Proceso
              <select
                required
                value={form.proceso_key}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    proceso_key: event.target.value,
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Seleccionar</option>
                {filteredProcesses.map((process) => (
                  <option key={process.key} value={process.key}>
                    {process.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  activo: event.target.checked,
                }))
              }
            />{" "}
            Tutorial activo
          </label>
          <label className="rounded-xl border border-dashed border-slate-300 p-4 text-sm font-semibold dark:border-slate-700">
            <span className="flex items-center gap-2">
              <Upload size={17} />{" "}
              {editing ? "Reemplazar video (opcional)" : "Archivo WebM recomendado"}
            </span>
            {editing && (
              <span className="mt-2 block text-xs font-normal text-slate-600 dark:text-slate-300">
                Archivo actual:{" "}
                <strong>
                  {editing.video_name ||
                    "Nombre no registrado; selecciona un archivo para reemplazarlo"}
                </strong>
              </span>
            )}
            <input
              required={!editing}
              type="file"
              accept="video/webm,video/mp4,video/quicktime"
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  video: event.target.files?.[0] || null,
                }))
              }
              className="mt-3 block w-full text-sm"
            />
            {form.video && (
              <span className="mt-2 block text-xs font-normal text-slate-600 dark:text-slate-300">
                Nuevo archivo: <strong>{form.video.name}</strong>
              </span>
            )}
            {saving && (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </label>
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving
              ? `Guardando ${progress}%`
              : editing
                ? "Guardar cambios"
                : "Crear tutorial"}
          </button>
        </div>
      </form>
    </div>
  );
}

function VideoForm({
  open,
  editing,
  form,
  setForm,
  processes,
  saving,
  progress,
  error,
  onPreview,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: CapacitacionVideo | null;
  form: typeof emptyForm;
  setForm: Dispatch<SetStateAction<typeof emptyForm>>;
  processes: CapacitacionProceso[];
  saving: boolean;
  progress: number;
  error: string;
  onPreview?: () => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  if (!open) return null;
  const modules = Array.from(
    new Set(processes.map((process) => process.modulo)),
  );
  const filteredProcesses = processes.filter(
    (process) => !form.modulo || process.modulo === form.modulo,
  );
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-4">
      <form
        onSubmit={onSubmit}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-700">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">
              Gestión de tutoriales
            </p>
            <h2 className="text-xl font-bold">
              {editing ? "Editar tutorial" : "Nuevo tutorial"}
            </h2>
          </div>
          <button type="button" onClick={onClose} title="Cerrar">
            <X />
          </button>
        </div>
        <div className="grid gap-4 overflow-y-auto p-5">
          <label className="text-sm font-semibold">
            Título
            <input
              required
              value={form.titulo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  titulo: event.target.value,
                }))
              }
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm font-semibold">
            Descripción
            <textarea
              required
              value={form.descripcion}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  descripcion: event.target.value,
                }))
              }
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Módulo
              <select
                required
                value={form.modulo}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    modulo: event.target.value,
                    proceso_key: "",
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Seleccionar</option>
                {modules.map((module) => (
                  <option key={module}>{module}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Proceso
              <select
                required
                value={form.proceso_key}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    proceso_key: event.target.value,
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Seleccionar</option>
                {filteredProcesses.map((process) => (
                  <option key={process.key} value={process.key}>
                    {process.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  activo: event.target.checked,
                }))
              }
            />{" "}
            Tutorial activo
          </label>
          <label className="rounded-xl border border-dashed border-slate-300 p-4 text-sm font-semibold dark:border-slate-700">
            <span className="flex items-center gap-2">
              <Upload size={17} />{" "}
              {editing ? "Reemplazar video (opcional)" : "Archivo WebM recomendado"}
            </span>
            <input
              required={!editing}
              type="file"
              accept="video/webm,video/mp4,video/quicktime"
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  video: event.target.files?.[0] || null,
                }))
              }
              className="mt-3 block w-full text-sm"
            />
            {saving && (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </label>
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold"
          >
            Cancelar
          </button>
          <button
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving
              ? `Guardando ${progress}%`
              : editing
                ? "Guardar cambios"
                : "Crear tutorial"}
          </button>
        </div>
      </form>
    </div>
  );
}
