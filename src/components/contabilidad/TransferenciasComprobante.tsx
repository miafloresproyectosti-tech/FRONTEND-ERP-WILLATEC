import { useEffect, useState } from "react";
import { useAuth } from "../../AuthContext";
import api from "../../services/api";
import type { Comprobante } from "../../services/contabilidad.service";

type Solicitud = {
  id: number;
  estado: string;
  origen: string;
  destino: string;
  motivo: string;
  motivo_revision?: string;
};

export default function TransferenciasComprobante({
  comprobante,
  alCambiar,
}: {
  comprobante: Comprobante;
  alCambiar: () => void;
}) {
  const { user, hasPermission } = useAuth();
  const puedeSolicitar = user?.role?.toLowerCase() === "contabilidad";
  const puedeResolver =
    user?.role?.toLowerCase() === "superadmin" ||
    (user?.role?.toLowerCase() === "admin" &&
      hasPermission("contabilidad.comprobantes.transferencias.aprobar"));
  const [historial, setHistorial] = useState<Solicitud[]>([]);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const url = `/contabilidad/comprobantes/${comprobante.id}/transferencias`;
  const destino = comprobante.tipo_operacion === "compra" ? "gasto" : "compra";
  const pendiente = historial.find(
    (solicitud) => solicitud.estado === "pendiente",
  );

  useEffect(() => {
    let activo = true;
    api
      .get<Solicitud[]>(url)
      .then(({ data }) => {
        if (activo) setHistorial(data);
      })
      .catch(() => {
        if (activo)
          setError("No se pudo consultar el historial de transferencias.");
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [url]);

  async function guardar(estado?: "aprobada" | "rechazada") {
    setCargando(true);
    setError("");
    try {
      const { data } =
        estado && pendiente
          ? await api.patch<Solicitud>(`${url}/${pendiente.id}`, {
              estado,
              motivo: motivo.trim() || null,
            })
          : await api.post<Solicitud>(url, { motivo: motivo.trim() });
      setHistorial((anterior) => [
        data,
        ...anterior.filter((solicitud) => solicitud.id !== data.id),
      ]);
      setMotivo("");
      if (estado === "aprobada") alCambiar();
    } catch (fallo: unknown) {
      const respuesta = fallo as { response?: { data?: { message?: string } } };
      setError(
        respuesta.response?.data?.message ||
          "No se pudo guardar la transferencia.",
      );
    } finally {
      setCargando(false);
    }
  }

  if (comprobante.tipo_operacion === "venta") return null;
  const habilitarSolicitud =
    puedeSolicitar && !pendiente && comprobante.estado !== "anulado";
  return (
    <section className="space-y-2 rounded-xl border p-3 text-sm">
      <h3 className="font-semibold">Transferencias contables</h3>
      <p>
        {comprobante.serie}-{comprobante.numero} ·{" "}
        {comprobante.proveedor?.nombre ||
          comprobante.emisor_nombre ||
          "Proveedor sin identificar"}
      </p>
      <p>
        {comprobante.moneda?.codigo} {comprobante.total} ·{" "}
        {comprobante.tipo_operacion} → {destino}
      </p>
      <p>
        Cuenta por pagar{" "}
        {comprobante.cuenta_por_pagar?.id ||
          comprobante.cuenta_por_pagar_id ||
          "sin generar"}
      </p>
      {historial.map((solicitud) => (
        <p key={solicitud.id}>
          {solicitud.origen} → {solicitud.destino} · {solicitud.estado} ·{" "}
          {solicitud.motivo}
          {solicitud.motivo_revision && ` · ${solicitud.motivo_revision}`}
        </p>
      ))}
      {(habilitarSolicitud || (pendiente && puedeResolver)) && (
        <label className="block">
          Motivo
          <textarea
            className="block w-full rounded border p-2"
            maxLength={2000}
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </label>
      )}
      {habilitarSolicitud && (
        <button
          disabled={cargando || motivo.trim().length < 5}
          onClick={() => guardar()}
        >
          Solicitar transferencia
        </button>
      )}
      {pendiente && puedeResolver && (
        <div className="flex gap-4">
          <button disabled={cargando} onClick={() => guardar("aprobada")}>
            Aprobar transferencia
          </button>
          <button disabled={cargando} onClick={() => guardar("rechazada")}>
            Rechazar transferencia
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {cargando && <p role="status">Procesando transferencia…</p>}
    </section>
  );
}
