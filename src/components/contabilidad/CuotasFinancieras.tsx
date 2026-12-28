import { useEffect, useState } from "react";
import api from "../../services/api";
import { generarCuotasMensuales } from "../../utils/cuotasMensuales";

export type AsignacionCuota = { cuota: number; monto: number };
type Cuota = {
  numero: number;
  importe: number;
  vencimiento: string;
  estado: string;
  saldo: number;
  abonado: number;
  movimientos: {
    movimiento_id: number;
    fecha?: string;
    estado: string;
    monto: number;
  }[];
};

export default function CuotasFinancieras({
  tipo,
  id,
  saldo,
  editable,
  alCargar,
  alEditar,
  alAsignar,
}: {
  tipo: "pagar" | "cobrar";
  id: number;
  saldo: number;
  editable?: boolean;
  alCargar?: (cuotas: Cuota[]) => void;
  alEditar?: (pendiente: boolean) => void;
  alAsignar?: (asignaciones: AsignacionCuota[]) => void;
}) {
  const [cuotas, setCuotas] = useState<Cuota[]>([]);
  const [cantidad, setCantidad] = useState("");
  const [primeraFecha, setPrimeraFecha] = useState("");
  const borrador = generarCuotasMensuales(saldo, Number(cantidad), primeraFecha);
  const [asignadas, setAsignadas] = useState<Record<number, string>>({});
  const [ocupado, setOcupado] = useState(true);
  const [consultado, setConsultado] = useState(false);
  const [error, setError] = useState("");
  const ruta = `/contabilidad/cuentas-por-${tipo}/${id}/cuotas`;
  useEffect(() => {
    let vigente = true;
    setConsultado(false);
    api
      .get<Cuota[]>(ruta)
      .then(({ data }) => {
        if (vigente) {
          setConsultado(true);
          setCuotas(data);
          alCargar?.(data);
        }
      })
      .catch(() => {
        if (vigente) setError("No se pudo consultar el cronograma.");
      })
      .finally(() => {
        if (vigente) setOcupado(false);
      });
    return () => {
      vigente = false;
    };
  }, [ruta, alCargar]);

  const pendiente = Boolean(cantidad || primeraFecha);
  useEffect(() => {
    alEditar?.(pendiente || ocupado);
  }, [alEditar, pendiente, ocupado]);

  async function guardar() {
    if (ocupado || !borrador.length) return;
    setOcupado(true);
    setError("");
    try {
      const { data } = await api.post<Cuota[]>(ruta, { cuotas: borrador });
      setCuotas(data);
      alCargar?.(data);
      setCantidad("");
      setPrimeraFecha("");
    } catch (fallo: unknown) {
      const respuesta = fallo as { response?: { data?: { message?: string } } };
      setError(
        respuesta.response?.data?.message ||
          "No se pudo guardar el cronograma.",
      );
    } finally {
      setOcupado(false);
    }
  }

  const asignar = (numero: number, importe: string) => {
    const valores = { ...asignadas, [numero]: importe };
    setAsignadas(valores);
    alAsignar?.(
      Object.entries(valores)
        .filter(([, monto]) => Number(monto) > 0)
        .map(([cuota, monto]) => ({
          cuota: Number(cuota),
          monto: Number(monto),
        })),
    );
  };

  if (alAsignar && !editable && !cuotas.length && !error && !ocupado) return null;
  return (
    <section className="space-y-2 rounded-xl border p-3 text-sm">
      <h3 className="font-semibold">
        {alAsignar
          ? "Distribución por cuotas, en moneda de la cuenta"
          : "Cronograma de cuotas"}
      </h3>
      {error && <p role="alert">{error}</p>}
      {ocupado && <p role="status">Consultando cuotas…</p>}
      {cuotas.map((cuota) => (
        <div className="space-y-1 border-b pb-2" key={cuota.numero}>
          <p>
            Cuota {cuota.numero} · {cuota.vencimiento} · {cuota.estado}
          </p>
          <p>
            Original {cuota.importe.toFixed(2)} · Abonado{" "}
            {cuota.abonado.toFixed(2)} · Saldo {cuota.saldo.toFixed(2)}
          </p>
          {alAsignar && cuota.saldo > 0 && (
            <label>
              Aplicar a cuota {cuota.numero}{" "}
              <input
                type="number"
                min="0"
                max={cuota.saldo}
                step="0.01"
                value={asignadas[cuota.numero] || ""}
                onChange={(e) => asignar(cuota.numero, e.target.value)}
                className="rounded border p-1"
              />
            </label>
          )}
          {!alAsignar &&
            cuota.movimientos.map((movimiento) => (
              <p key={movimiento.movimiento_id}>
                Movimiento #{movimiento.movimiento_id} · {movimiento.fecha} ·{" "}
                {movimiento.monto.toFixed(2)} · {movimiento.estado}
              </p>
            ))}
        </div>
      ))}
      {editable && !ocupado && !cuotas.length && saldo > 0 && consultado && (
        <div className="space-y-3">
          <p className="text-slate-600">El saldo de <strong>{saldo.toFixed(2)}</strong> se divide en cuotas mensuales. El primer vencimiento fija el día de pago de cada mes.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="font-medium">Número de cuotas
              <input type="number" min={1} max={120} step={1} placeholder="Ej. 3"
                className="mt-1 block w-full rounded-lg border px-3 py-2" value={cantidad}
                onChange={(e) => setCantidad(e.target.value)} />
            </label>
            <label className="font-medium">Primer vencimiento
              <input type="date" className="mt-1 block w-full rounded-lg border px-3 py-2"
                value={primeraFecha} onChange={(e) => setPrimeraFecha(e.target.value)} />
            </label>
          </div>
          {cantidad && (!Number.isInteger(Number(cantidad)) || Number(cantidad) < 1 || Number(cantidad) > 120 || Number(cantidad) > Math.round(saldo * 100)) &&
            <p role="alert" className="text-red-700">Ingresa entre 1 y {Math.min(120, Math.round(saldo * 100))} cuotas. Cada cuota debe ser de al menos 0.01.</p>}
          {borrador.length > 0 && <>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
              <table aria-label="Vista previa del cronograma" className="w-full text-left text-sm tabular-nums">
                <thead className="sticky top-0 bg-slate-100 text-xs text-slate-600">
                  <tr><th className="p-2">Cuota</th><th className="p-2">Vencimiento</th><th className="p-2 text-right">Importe</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {borrador.map((fila, indice) => <tr key={fila.vencimiento}>
                    <td className="p-2">{indice + 1}</td>
                    <td className="p-2">{fila.vencimiento.split("-").reverse().join("/")}</td>
                    <td className="p-2 text-right">{fila.importe}</td>
                  </tr>)}
                </tbody>
                <tfoot className="sticky bottom-0 bg-blue-50 font-semibold text-blue-900">
                  <tr><th colSpan={2} className="p-2">Total</th><td className="p-2 text-right">{saldo.toFixed(2)}</td></tr>
                </tfoot>
              </table>
            </div>
            {Number(primeraFecha.slice(-2)) > 28 && <p className="text-xs text-slate-600">Si el día elegido no existe en un mes, la cuota vence el último día de ese mes.</p>}
            <p className="text-xs text-slate-600">Guardar el cronograma fija los importes y las fechas. Los abonos anteriores se conservan.</p>
          </>}
          <div className="flex flex-wrap gap-3">
            {pendiente && <button type="button" className="rounded-lg border px-3 py-2 font-semibold" onClick={() => {
              setCantidad("");
              setPrimeraFecha("");
              setError("");
            }}>Cancelar cuotas</button>}
            <button type="button" disabled={!borrador.length || ocupado} className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white disabled:opacity-40"
              onClick={() => void guardar()}>Guardar cronograma</button>
          </div>
        </div>
      )}
    </section>
  );
}
