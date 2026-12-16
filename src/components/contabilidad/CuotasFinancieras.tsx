import { useEffect, useState } from "react";
import api from "../../services/api";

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
  alAsignar,
}: {
  tipo: "pagar" | "cobrar";
  id: number;
  saldo: number;
  editable?: boolean;
  alAsignar?: (asignaciones: AsignacionCuota[]) => void;
}) {
  const [cuotas, setCuotas] = useState<Cuota[]>([]);
  const [borrador, setBorrador] = useState<
    { importe: string; vencimiento: string }[]
  >([]);
  const [asignadas, setAsignadas] = useState<Record<number, string>>({});
  const [ocupado, setOcupado] = useState(true);
  const [error, setError] = useState("");
  const ruta = `/contabilidad/cuentas-por-${tipo}/${id}/cuotas`;
  useEffect(() => {
    let vigente = true;
    api
      .get<Cuota[]>(ruta)
      .then(({ data }) => {
        if (vigente) setCuotas(data);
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
  }, [ruta]);

  async function guardar() {
    setOcupado(true);
    setError("");
    try {
      const { data } = await api.post<Cuota[]>(ruta, { cuotas: borrador });
      setCuotas(data);
      setBorrador([]);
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

  if (alAsignar && !cuotas.length && !error && !ocupado) return null;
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
      {!alAsignar && editable && !cuotas.length && saldo > 0 && (
        <>
          <p>
            Define importes y fechas por el saldo pendiente de{" "}
            {saldo.toFixed(2)}. Los pagos anteriores se conservan sin asignar.
          </p>
          {borrador.map((fila, indice) => (
            <div className="flex flex-wrap gap-2" key={indice}>
              <label>
                Importe{" "}
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={fila.importe}
                  onChange={(e) =>
                    setBorrador((actual) =>
                      actual.map((item, i) =>
                        i === indice
                          ? { ...item, importe: e.target.value }
                          : item,
                      ),
                    )
                  }
                  className="w-24 rounded border p-1"
                />
              </label>
              <label>
                Vencimiento{" "}
                <input
                  type="date"
                  value={fila.vencimiento}
                  onChange={(e) =>
                    setBorrador((actual) =>
                      actual.map((item, i) =>
                        i === indice
                          ? { ...item, vencimiento: e.target.value }
                          : item,
                      ),
                    )
                  }
                  className="rounded border p-1"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setBorrador((actual) => actual.filter((_, i) => i !== indice))
                }
              >
                Quitar
              </button>
            </div>
          ))}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={ocupado || borrador.length >= 120}
              onClick={() =>
                setBorrador((actual) => [
                  ...actual,
                  { importe: "", vencimiento: "" },
                ])
              }
            >
              Añadir cuota
            </button>
            {borrador.length > 0 && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void guardar()}
              >
                Guardar cronograma
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
