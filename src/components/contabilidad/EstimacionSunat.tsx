import { useRef, useState } from "react";
import { Calculator, Download, Info, Loader2, X } from "lucide-react";
import api from "../../services/api";

import { aviso, generarEstimacionXlsx, grupos, secciones, type Reporte } from "../../utils/estimacionSunatXlsx";

const moneda = (valor: number) =>
  valor.toLocaleString("es-PE", { style: "currency", currency: "PEN" });

export default function EstimacionSunat() {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [exportando, setExportando] = useState(false);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState("");
  const [cambio, setCambio] = useState("");
  const [manual, setManual] = useState(false);
  const [pendiente, setPendiente] = useState(false);
  function cambiarPeriodo() {
    setReporte(null);
    setError("");
  }
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function calcular() {
    setCargando(true);
    setPendiente(true);
    setError("");
    try {
      const { data } = await api.get<Reporte>(
        "/contabilidad/estimacion-sunat",
        {
          params: {
            anio,
            mes: mes || undefined,
            tipo_cambio: manual ? cambio : undefined,
          },
        },
      );
      setReporte(data);
      setPendiente(false);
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
    if (!reporte || pendiente || exportando) return;
    setExportando(true);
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
    } finally {
      setExportando(false);
    }
  }

  const campo = "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white";
  const meses = Array.from({ length: 12 }, (_, i) =>
    new Date(2026, i, 1).toLocaleString("es-PE", { month: "long" }),
  );
  const periodo = reporte?.mes ? meses[reporte.mes - 1] + " de " + reporte.anio : "Todo el año " + reporte?.anio;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogo.current?.showModal();
          if (!reporte && !cargando) void calcular();
        }}
        className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
      >
        <Calculator size={17} /> Estimación de pago SUNAT
      </button>
      <dialog
        ref={dialogo}
        aria-labelledby="titulo-sunat"
        className="fixed inset-0 m-auto max-h-[92dvh] w-[96vw] max-w-5xl overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="flex max-h-[92dvh] flex-col">
          <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-700">
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Calculator size={22} /></span>
            <h2 id="titulo-sunat" className="flex-1 text-lg font-bold sm:text-xl">Estimación de pago SUNAT</h2>
            <button type="button" aria-label="Cerrar estimación" onClick={() => dialogo.current?.close()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={21} /></button>
          </header>
          <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6">
            <form className={`grid grid-cols-2 items-end gap-3 ${manual ? "lg:grid-cols-[1fr_1fr_1fr_1fr_auto]" : "lg:grid-cols-[1fr_1fr_1fr_auto]"} text-sm font-medium`}
              onSubmit={(evento) => {
                evento.preventDefault();
                if (!cargando) void calcular();
              }}>
              <label>Año
                <input type="number" min="1900" max="9999" required value={anio || ""} disabled={cargando}
                  onChange={(e) => { cambiarPeriodo(); setAnio(Number(e.target.value)); }} className={campo} />
              </label>
              <label>Mes
                <select value={mes} disabled={cargando} onChange={(e) => { cambiarPeriodo(); setMes(e.target.value); }} className={campo}>
                  <option value="">Todos los meses</option>
                  {meses.map((nombre, i) => <option key={nombre} value={i + 1}>{nombre.charAt(0).toUpperCase() + nombre.slice(1)}</option>)}
                </select>
              </label>
              <label>Conversión USD
                <select className={campo} disabled={cargando} value={manual ? "manual" : "auto"}
                  onChange={(e) => { setManual(e.target.value === "manual"); setReporte(null); setError(""); }}>
                  <option value="auto">TC guardado</option>
                  <option value="manual">Históricos sin TC</option>
                </select>
              </label>
              {manual && <label>TC histórico (S/ por US$)
                <input type="number" min="0.000001" step="0.000001" placeholder="Ej. 3.465" required value={cambio} disabled={cargando}
                  onChange={(e) => { setCambio(e.target.value); setPendiente(true); }} className={campo} />
              </label>}
              <button disabled={cargando || exportando} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
                {cargando ? <Loader2 className="animate-spin" size={17} /> : <Calculator size={17} />}
                {cargando ? "Calculando…" : "Calcular"}
              </button>
            </form>
            <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">Cada factura en dólares conserva el tipo de cambio de su registro. {manual ? "El valor manual se usa solo en esta estimación para documentos anteriores sin conversión." : "Si un documento anterior no tiene tasa, selecciona Históricos sin TC."}</p>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
            {cargando ? <p role="status" className="py-10 text-center text-sm text-slate-500">Consultando comprobantes del período…</p> : reporte && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <h3 className="text-base font-bold capitalize text-slate-900 dark:text-white">{periodo}</h3>
                  <span>{reporte.convertidos} en USD · {reporte.convertidos - reporte.historicos} con conversión guardada{reporte.historicos ? " · " + reporte.historicos + " con TC histórico manual" : ""}</span>
                </div>
                {pendiente && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Resultado anterior. Pulsa Calcular para actualizar antes de descargar.</p>}
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-live="polite">
                  <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <dt className="text-sm font-medium">Ventas</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">{moneda(reporte.totales.venta)}</dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <dt className="text-sm font-medium">Compras + gastos</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">{moneda(reporte.egresos)}</dd>
                  </div>
                  <div className="col-span-2 rounded-xl bg-blue-700 p-4 text-white sm:col-span-1">
                    <dt className="text-sm font-medium">IGV aproximado</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums">{moneda(reporte.resultado)}</dd>
                    <dd className="mt-1 text-xs text-blue-100">{reporte.resultado < 0 ? "Diferencia a favor estimada" : "Pago estimado a SUNAT"}</dd>
                  </div>
                </dl>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-right text-sm tabular-nums">
                    <thead className="bg-slate-50 dark:bg-slate-800"><tr>
                      <th className="p-3 text-left">Concepto</th><th className="p-3">Total</th><th className="p-3">IGV incluido (18/118)</th><th className="p-3">Sin IGV</th>
                    </tr></thead>
                    <tbody>{[
                      ["Ventas", reporte.totales.venta, reporte.igv_ventas, reporte.ventas_sin_igv],
                      ["Compras + gastos", reporte.egresos, reporte.igv_egresos, reporte.egresos_sin_igv],
                    ].map(([nombre, ...montos]) => <tr key={nombre} className="border-t border-slate-200 dark:border-slate-700">
                      <th className="p-3 text-left">{nombre}</th>
                      {montos.map((monto, i) => <td key={i} className="whitespace-nowrap p-3">{moneda(Number(monto))}</td>)}
                    </tr>)}</tbody>
                  </table>
                </div>
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  <Info size={16} className="mt-0.5 shrink-0" /><p>{aviso}</p>
                </div>
                <div className="space-y-3">
                  <h3 className="font-bold">Detalle por comprobante</h3>
                  {grupos.map((grupo) => {
                    const filas = reporte.grupos[grupo];
                    return <section key={grupo} className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                      <h4 className="flex flex-wrap items-center gap-2 bg-slate-50 px-4 py-3 text-sm font-semibold dark:bg-slate-800">
                        {secciones[grupo]}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-300">{filas.length ? filas.length + (filas.length === 1 ? " comprobante" : " comprobantes") : "Sin movimientos"}</span>
                        <span className="ml-auto tabular-nums">{moneda(reporte.totales[grupo])}</span>
                      </h4>
                      {filas.length > 0 && <div className="overflow-x-auto">
                        <table aria-label={secciones[grupo]} className="w-full min-w-[1030px] text-left text-sm tabular-nums">
                          <thead className="border-y border-slate-200 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                            <tr>{["Comprobante", grupo === "venta" ? "Cliente" : "Proveedor", "Emisión", "Registro", "TC venta / origen", "Monto original", "Notas de crédito", "Neto en soles"].map((titulo, i) =>
                              <th scope="col" className={i >= 5 ? "px-4 py-2 text-right" : "px-4 py-2"} key={titulo}>{titulo}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                            {filas.map((fila, i) => (
                              <tr key={i} className="hover:bg-blue-50/60 dark:hover:bg-slate-800">
                                <td className="whitespace-nowrap px-4 py-3 font-semibold">{fila.numero}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">Tipo {fila.tipo}</span></td>
                                <td className="max-w-60 break-words px-4 py-3">{fila.tercero || "—"}</td>
                                <td className="whitespace-nowrap px-4 py-3">{fila.fecha?.split("-").reverse().join("/") || "—"}</td>
                                <td className="whitespace-nowrap px-3 py-2">{fila.tc && fila.fecha_registro ? fila.fecha_registro.split("-").reverse().join("/") : "—"}</td>
                                <td className="whitespace-nowrap px-3 py-2">{fila.tc ? <><strong>{fila.tc.venta}</strong>
                                  <span className="block text-xs text-slate-500 dark:text-slate-300">{fila.tc.fecha ? "Cierre " + fila.tc.fecha.split("-").reverse().join("/") : fila.tc.fuente}</span></> : "PEN"}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right">{fila.moneda} {fila.original.toFixed(2)}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right">{fila.moneda} {fila.credito.toFixed(2)}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{moneda(fila.pen)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>}
                    </section>;
                  })}
                  {reporte.convertidos > 0 && <p className="text-xs text-slate-500 dark:text-slate-300">El importe en soles se fijó al registrar el documento. Las notas de crédito se descuentan con ese mismo tipo de cambio.</p>}
                </div>
              </>
            )}
          </div>
          <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-700">
            <button type="button" onClick={() => dialogo.current?.close()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Cerrar</button>
            <button type="button" disabled={!reporte || pendiente || cargando || exportando} onClick={exportar} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
              <Download size={16} />{exportando ? "Exportando…" : "Descargar Excel"}
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
