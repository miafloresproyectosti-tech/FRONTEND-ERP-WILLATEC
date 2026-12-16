import { useState } from "react";
import api from "../../services/api";

const secciones = {
  venta: "Ventas",
  compra: "Compras",
  gasto: "Gastos",
} as const;
type Grupo = keyof typeof secciones;
type Fila = {
  tipo: string;
  numero: string;
  tercero: string;
  fecha: string;
  moneda: string;
  original: number;
  credito: number;
  pen: number;
};
type Reporte = {
  grupos: Record<Grupo, Fila[]>;
  totales: Record<Grupo, number>;
  resultado: number;
  egresos: number;
  convertidos: number;
  tipo_cambio: number;
  anio: number;
  mes: number | null;
  generado_en: string;
  generado_por: string;
  referencial: boolean;
};
const grupos = Object.keys(secciones) as Grupo[];
const aviso =
  "Cálculo referencial basado en una fórmula provisional. No representa una determinación oficial de obligaciones tributarias ante SUNAT.";
const moneda = (valor: number) =>
  valor.toLocaleString("es-PE", { style: "currency", currency: "PEN" });
const celdas = (fila: Fila) => [
  fila.tipo,
  fila.numero,
  fila.tercero,
  fila.fecha,
  fila.moneda,
  fila.original,
  fila.credito,
  fila.pen,
];
const columnas = [
  "Tipo",
  "Comprobante",
  "Cliente o proveedor",
  "Emisión",
  "Moneda",
  "Original",
  "Notas de crédito",
  "PEN",
];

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
      const { Workbook } = await import("exceljs");
      const libro = new Workbook();
      const resumen = libro.addWorksheet("Resumen");
      resumen.addRows([
        ["Estimación referencial SUNAT"],
        ["Periodo", reporte.anio, reporte.mes ?? "Anual"],
        ["Generado", reporte.generado_en, reporte.generado_por],
        [
          "Tipo de cambio",
          reporte.tipo_cambio,
          reporte.referencial ? "Referencial" : "Ingresado",
        ],
        ["Comprobantes convertidos", reporte.convertidos],
        ...grupos.map((grupo) => [secciones[grupo], reporte.totales[grupo]]),
        ["Compras más gastos", reporte.egresos],
        ["Resultado", reporte.resultado],
        ["Ventas - (Compras + Gastos)"],
        [aviso],
      ]);
      const agregar = (nombre: string, filas: Fila[]) => {
        const hoja = libro.addWorksheet(nombre);
        hoja.addRow(columnas);
        hoja.addRows(filas.map(celdas));
        hoja.columns.forEach((columna, indice) => {
          columna.width = indice === 2 ? 36 : 19;
        });
        hoja.getRow(1).font = { bold: true };
      };
      grupos.forEach((grupo) =>
        agregar(secciones[grupo], reporte.grupos[grupo]),
      );
      agregar(
        "Conversiones USD a PEN",
        grupos
          .flatMap((grupo) => reporte.grupos[grupo])
          .filter((fila) => fila.moneda === "USD"),
      );
      const datos = await libro.xlsx.writeBuffer();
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
