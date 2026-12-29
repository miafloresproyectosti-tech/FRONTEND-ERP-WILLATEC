import { useEffect, useState } from "react";
import api from "../../services/api";
import type { CuentaPorCobrar } from "../../services/contabilidad.service";

type Correo = {
  id: number;
  tipo: string;
  destinatario: string;
  asunto: string;
  estado: string;
  intentos: number;
  created_at: string;
  error?: string;
};

export default function ConfiguracionCobranza({
  cuenta,
  editable,
}: {
  cuenta: CuentaPorCobrar;
  editable: boolean;
}) {
  const [entidad, setEntidad] = useState(Boolean(cuenta.entidad_estado));
  const [activa, setActiva] = useState(Boolean(cuenta.cobranza_automatica));
  const [correo, setCorreo] = useState(cuenta.correo_cobranza || "");
  const [mensajes, setMensajes] = useState<Correo[]>([]);
  const [pagina, setPagina] = useState(1);
  const [ultima, setUltima] = useState(1);
  const [aviso, setAviso] = useState("");
  const [cargando, setCargando] = useState(true);
  const [errorHistorial, setErrorHistorial] = useState("");
  const [guardando, setGuardando] = useState(false);
  const ruta = `/contabilidad/cuentas-por-cobrar/${cuenta.id}`;
  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setErrorHistorial("");
    api
      .get(`${ruta}/comunicaciones`, { params: { page: pagina } })
      .then(({ data }) => {
        if (vigente) {
          setMensajes(data.data);
          setUltima(data.last_page);
        }
      })
      .catch(() => {
        if (vigente)
          setErrorHistorial("No se pudo consultar el historial de comunicaciones.");
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => {
      vigente = false;
    };
  }, [ruta, pagina]);

  async function guardar() {
    if (
      !window.confirm(
        activa && !entidad
          ? "¿Habilitar los recordatorios diarios a las 10:00 a. m.?"
          : "¿Deshabilitar los recordatorios de esta cuenta?",
      )
    )
      return;
    setGuardando(true);
    setAviso("");
    try {
      await api.patch(`${ruta}/cobranza`, {
        entidad_estado: entidad,
        cobranza_automatica: !entidad && activa,
        correo_cobranza: entidad ? null : correo || null,
      });
      setAviso("Configuración guardada.");
    } catch {
      setAviso("No se pudo guardar. Verifica que el correo sea válido.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="space-y-4 text-sm">
      <form className="space-y-4 rounded-xl border border-slate-200 bg-white p-4"
        onSubmit={(evento) => { evento.preventDefault(); void guardar(); }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex flex-wrap items-center gap-2 text-base font-bold">Cobranza automática
              <span className={"rounded-full px-2 py-0.5 text-xs font-semibold " + (activa && !entidad ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600")}>
                {activa && !entidad ? "Activada" : "Desactivada"}
              </span>
            </h3>
            <p className="mt-1 text-sm text-slate-600">El sistema revisa las facturas a diario a las 10:00 a. m. Los avisos empiezan 10 días antes del vencimiento y continúan si hay saldo pendiente.</p>
          </div>
          <button type="button" role="switch" aria-label="Enviar recordatorios automáticos" aria-checked={activa && !entidad}
            disabled={!editable || entidad || guardando} onClick={() => setActiva(!activa)}
            className={"mt-1 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed " + (activa && !entidad ? "bg-blue-700" : "bg-slate-300")}>
            <span className={"h-5 w-5 rounded-full bg-white shadow transition-transform " + (activa && !entidad ? "translate-x-5" : "")} />
          </button>
        </div>
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          <input type="checkbox" className="h-4 w-4 accent-blue-700" checked={entidad} disabled={!editable || guardando}
            onChange={(e) => { setEntidad(e.target.checked); if (e.target.checked) setActiva(false); }} />
          El cliente es una entidad del Estado
        </label>
        {entidad ? <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Las entidades del Estado están excluidas de los envíos automáticos. Al guardar se quitará el correo de esta cuenta.</p> :
          <label className="block font-semibold">Correo del cliente
            <input type="email" value={correo} disabled={!editable || guardando} required={activa}
              placeholder="nombre@empresa.com" onChange={(e) => setCorreo(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50" />
            <span className="mt-1.5 block text-xs font-normal text-slate-600">{activa ? "Aquí se enviarán los avisos de vencimiento, mora y confirmación del pago completo." : "Los correos automáticos están desactivados para esta cuenta."}</span>
          </label>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {aviso && <p role="status" className="flex-1 text-slate-700">{aviso}</p>}
          {editable && <button disabled={guardando} className="w-full rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:w-auto">
            {guardando ? "Guardando…" : "Guardar configuración"}
          </button>}
        </div>
      </form>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="font-bold">Historial de comunicaciones</h3>
        {cargando && <p role="status">Consultando comunicaciones…</p>}
        {errorHistorial && <p role="alert" className="text-red-700">{errorHistorial}</p>}
        {!cargando && !mensajes.length && !errorHistorial && <p className="text-slate-500">Aún no se han registrado correos para esta cuenta.</p>}
        {!cargando && !errorHistorial && mensajes.map((mensaje) => (
          <article className="space-y-1 border-t border-slate-100 pt-3" key={mensaje.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong className="break-words">{mensaje.asunto}</strong>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold capitalize">{mensaje.estado}</span>
            </div>
            <p className="break-all text-slate-600">{mensaje.destinatario}</p>
            <p className="text-xs text-slate-500">{new Date(mensaje.created_at).toLocaleString("es-PE", { timeZone: "America/Lima" })} · Intentos: {mensaje.intentos}</p>
            {mensaje.error && <p className="break-words text-red-700">{mensaje.error}</p>}
          </article>
        ))}
        {ultima > 1 && <div className="flex items-center justify-between">
          <button className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>{pagina} / {ultima}</span>
          <button className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={pagina >= ultima} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>}
      </div>
    </section>
  );
}
