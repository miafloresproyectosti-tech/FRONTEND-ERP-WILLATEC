import { useState } from "react";
import api from "../../services/api";

import { aviso, celdas, columnas, generarEstimacionXlsx, grupos, secciones, type Reporte } from "../../utils/estimacionSunatXlsx";

const moneda = (valor: number) =>
  valor.toLocaleString("es-PE", { style: "currency", currency: "PEN" });

export default function EstimacionSunat() {
  const [abierto, setAbierto] = useState(false);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState("");
  const [cambio, setCambio] = useState("3.30");
  const [editado, setEditado] = useState(false);
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function calcular() {
    setCargando(true);
    setError("");
    try {
      const { data } = await api.get<Reporte>(
        "/contabilidad/estimacion-sunat",
        {
          params: {
            anio,
            mes: mes || undefined,
            tipo_cambio: editado ? cambio : undefined,
          },
        },
      );
      setReporte(data);
    } catch (fallo: unknown) {
      const respuesta = fallo as { response?: { data?: { message?: string } } };
      setError(
        respuesta.response?.data?.message ||
          "No se pudo calcular la estimación.",
      );
    } finally {
      setCargando(false);
    }
  }

  async function exportar() {
    if (!reporte) return;
    setError("");
    try {
      const datos = await generarEstimacionXlsx(reporte);
      const archivo = URL.createObjectURL(
        new Blob([datos], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const enlace = document.createElement("a");
      enlace.href = archivo;
      enlace.download = `estimacion-sunat-${reporte.anio}.xlsx`;
      enlace.click();
      window.setTimeout(() => URL.revokeObjectURL(archivo), 60_000);
    } catch {
      setError("No se pudo exportar el reporte.");
    }
  }

  return (
    <>
      <button
        onClick={() => {
          setAbierto(true);
          if (!reporte) void calcular();
        }}
        className="rounded-xl border px-3 py-2 text-sm font-semibold"
      >
        Estimación de pago SUNAT
      </button>
      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Estimación de pago SUNAT"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-5xl space-y-4 overflow-auto rounded-2xl bg-white p-5 dark:bg-slate-900">
            <div className="flex justify-between">
              <h2 className="font-semibold">Estimación de pago SUNAT</h2>
              <button onClick={() => setAbierto(false)}>Cerrar</button>
            </div>
            <p className="text-sm">{aviso}</p>
            <form
              className="flex flex-wrap gap-3"
              onSubmit={(evento) => {
                evento.preventDefault();
                void calcular();
              }}
            >
              <label>
                Año{" "}
                <input
                  type="number"
                  min="1900"
                  max="9999"
                  value={anio}
                  onChange={(e) => setAnio(Number(e.target.value))}
                  className="w-24 rounded border p-1"
                />
              </label>
              <label>
                Mes{" "}
                <select
                  value={mes}
                  onChange={(e) => setMes(e.target.value)}
                  className="rounded border p-1"
                >
                  <option value="">Todos</option>
                  {Array.from({ length: 12 }, (_, indice) => (
                    <option key={indice} value={indice + 1}>
                      {indice + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tipo de cambio{" "}
                <input
                  type="number"
                  min="0.000001"
                  step="0.000001"
                  required
                  value={cambio}
                  onChange={(e) => {
                    setCambio(e.target.value);
                    setEditado(true);
                  }}
                  className="w-28 rounded border p-1"
                />
              </label>
              <button disabled={cargando}>
                {cargando ? "Calculando…" : "Calcular"}
              </button>
            </form>
            {error && <p role="alert">{error}</p>}
            {reporte && (
              <>
                <p>
                  Periodo {reporte.mes ? `${reporte.mes}/` : ""}
                  {reporte.anio} · Tipo de cambio {reporte.tipo_cambio} (
                  {reporte.referencial ? "referencial" : "ingresado"}) ·{" "}
                  {reporte.convertidos} convertidos
                </p>
                {grupos.map((grupo) => (
                  <section key={grupo} className="space-y-2">
                    <h3 className="font-semibold">
                      {secciones[grupo]} · {moneda(reporte.totales[grupo])}
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr>
                            {columnas.map((columna) => (
                              <th className="p-2" key={columna}>
                                {columna}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {reporte.grupos[grupo].map((fila, indice) => (
                            <tr
                              key={indice}
                              className={
                                fila.moneda === "USD"
                                  ? "bg-blue-50 dark:bg-blue-950"
                                  : ""
                              }
                            >
                              {celdas(fila).map((valor, celda) => (
                                <td className="p-2" key={celda}>
                                  {typeof valor === "number"
                                    ? valor.toFixed(2)
                                    : valor}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
                <p>Compras más gastos {moneda(reporte.egresos)}</p>
                <p className="font-bold">
                  Resultado {moneda(reporte.resultado)}
                </p>
                <button className="rounded-lg border p-2" onClick={exportar}>
                  Descargar XLSX
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
