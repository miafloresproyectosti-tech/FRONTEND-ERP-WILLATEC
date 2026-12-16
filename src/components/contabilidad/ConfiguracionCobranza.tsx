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
  const [guardando, setGuardando] = useState(false);
  const ruta = `/contabilidad/cuentas-por-cobrar/${cuenta.id}`;
  useEffect(() => {
    let vigente = true;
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
          setAviso("No se pudo consultar el historial de comunicaciones.");
      });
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
    <section className="space-y-3 rounded-xl border p-3 text-sm">
      <h3 className="font-semibold">Cobranza automática</h3>
      <form
        className="space-y-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          void guardar();
        }}
      >
        <label className="block">
          <input
            type="checkbox"
            checked={entidad}
            disabled={!editable || guardando}
            onChange={(e) => {
              setEntidad(e.target.checked);
              if (e.target.checked) setActiva(false);
            }}
          />{" "}
          ¿Es una entidad del Estado?
        </label>
        <label className="block">
          <input
            type="checkbox"
            checked={activa}
            disabled={!editable || entidad || guardando}
            onChange={(e) => setActiva(e.target.checked)}
          />{" "}
          Enviar recordatorios automáticos
        </label>
        <label className="block">
          Correo de cobranza{" "}
          <input
            type="email"
            value={correo}
            disabled={!editable || entidad || guardando}
            required={activa && !entidad}
            onChange={(e) => setCorreo(e.target.value)}
            className="w-full rounded border p-2"
          />
        </label>
        <p>
          {entidad
            ? "Según los lineamientos internos de la empresa, no se enviarán correos automáticos de cobranza para esta cuenta."
            : "Este correo electrónico será utilizado para enviar los recordatorios automáticos relacionados con el vencimiento y pago de la factura."}
        </p>
        {editable && (
          <button disabled={guardando}>Guardar configuración</button>
        )}
      </form>
      {aviso && <p role="status">{aviso}</p>}
      <h4 className="font-semibold">Historial de comunicaciones</h4>
      {mensajes.length === 0 && <p>No hay comunicaciones registradas.</p>}
      {mensajes.map((mensaje) => (
        <p className="border-t pt-2" key={mensaje.id}>
          {mensaje.asunto} · {mensaje.destinatario} · {mensaje.created_at} ·{" "}
          {mensaje.estado} · Intentos {mensaje.intentos}
          {mensaje.error && ` · ${mensaje.error}`}
        </p>
      ))}
      {ultima > 1 && (
        <div className="flex gap-3">
          <button disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
            Anterior
          </button>
          <button
            disabled={pagina >= ultima}
            onClick={() => setPagina(pagina + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </section>
  );
}
