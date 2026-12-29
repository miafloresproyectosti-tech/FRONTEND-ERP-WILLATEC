import { hasAnyExactPermission } from "../utils/permissions";
import HistorialFinanciero from "../components/contabilidad/HistorialFinanciero";
import CuotasFinancieras, { type AsignacionCuota } from "../components/contabilidad/CuotasFinancieras";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import TransferenciasComprobante from "../components/contabilidad/TransferenciasComprobante";
import { ReceiptText, History, X, ArrowLeftRight, Paperclip, ClipboardPaste, Trash2, Banknote, CreditCard, Building2, UserRound, CalendarClock, Eye, HandCoins, Landmark, Loader2, Pencil, Search, XCircle } from "lucide-react";
import { useAuth } from "../AuthContext";

import {
  getCuentaPorPagar,
  getCuentasPorPagar,
  registrarPago,
  actualizarSeguimientoCuentaPorPagar,
  ampliarVencimientoCuentaPorPagar,
  type CuentaPorPagar,
} from "../services/contabilidad.service";

const estados = ["todos", "pendiente", "parcial", "pagada", "vencida", "anulada"];
const perPageOptions = [5, 10, 25, 50, 100];
const condicionesPago = ["contado", "cheque_30_dias", "credito_15_dias", "credito_30_dias", "credito_45_dias", "credito_60_dias", "efectivo_dev", "tarjeta_dev"];
const labelize = (value?: string | null) => (value || "-").replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
const money = (value: unknown, symbol = "S/") => `${symbol} ${Number(value || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dueSourceLabel: Record<string, string> = {
  comprobante: "Indicado en comprobante",
  credito_proveedor: "Crédito del proveedor",
  contado: "Pago al contado",
  sin_fecha: "Sin fecha definida",
};
const formatDate = (value?: string | null) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("es-PE") : "-";

function formatoImporte(valor: string) {
  const [entero, decimal] = valor.split(".");
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimal === undefined ? miles : miles + "." + decimal;
}

function editarImporte(campo: HTMLInputElement, actualizar: (valor: string) => void) {
  const texto = campo.value;
  const posicion = campo.selectionStart ?? texto.length;
  const valor = texto.replace(/,/g, "");
  if (!/^\d*(\.\d{0,2})?$/.test(valor)) return;

  const visible = formatoImporte(valor);
  const caracteres = texto.slice(0, posicion).replace(/,/g, "").length;
  let cursor = 0;
  let leidos = 0;
  while (cursor < visible.length && leidos < caracteres) {
    if (visible[cursor] !== ",") leidos++;
    cursor++;
  }
  campo.value = visible;
  campo.setSelectionRange(cursor, cursor);
  actualizar(valor);
}

export default function CuentasPorPagar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canWrite = hasAnyExactPermission(user, "contabilidad.cxp.pagos", "contabilidad.cxp", "contabilidad");
  const canManageCheques = hasAnyExactPermission(user, "contabilidad.cheques");
  const [rows, setRows] = useState<CuentaPorPagar[]>([]);
  const [detail, setDetail] = useState<CuentaPorPagar | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [estado, setEstado] = useState("todos");
  const [page, setPage] = useState(1);
  const [asignaciones, setAsignaciones] = useState<AsignacionCuota[]>([]);
  const [anio, setAnio] = useState("");
  const [mes, setMes] = useState("");
  const [perPage, setPerPage] = useState(10);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [paying, setPaying] = useState<CuentaPorPagar | null>(null);
  const [monto, setMonto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [metodoPago, setMetodoPago] = useState("transferencia");
  const [pagadoPor, setPagadoPor] = useState("");
  const [montoDesembolsado, setMontoDesembolsado] = useState("");
  const [numeroCuotas, setNumeroCuotas] = useState("1");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const puedeVerTransferencias = hasAnyExactPermission(user, "contabilidad.comprobantes", "contabilidad", "contabilidad.comprobantes.transferencias.aprobar");
  const [transferencia, setTransferencia] = useState<CuentaPorPagar | null>(null);
  const [tipoOperacion, setTipoOperacion] = useState("compra");
  const [paymentCurrency, setPaymentCurrency] = useState("1");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [tracking, setTracking] = useState<CuentaPorPagar | null>(null);
  const [trackingForm, setTrackingForm] = useState<{ estado_operativo: string; fecha_estimada_pago: string; condicion_pago?: string; detraccion_monto_programado: string; detraccion_fecha_programada: string }>({ estado_operativo: "registrado", fecha_estimada_pago: "", condicion_pago: "contado", detraccion_monto_programado: "", detraccion_fecha_programada: "" });
  const [extending, setExtending] = useState<CuentaPorPagar | null>(null);
  const [extensionForm, setExtensionForm] = useState({ fecha_nueva: "", motivo: "" });
  const requestId = useRef(0);

  const fetchRows = async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await getCuentasPorPagar({ page, perPage, search, estado, tipoOperacion, anio, mes });
      if (currentRequest !== requestId.current) return;
      setRows(response.data);
      setLastPage(response.last_page);
      setTotal(response.total);
    } catch (err: any) {
      if (currentRequest !== requestId.current) return;
      setError(err?.response?.data?.message || "No se pudieron cargar las cuentas por pagar.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(fetchRows, 250);
    return () => window.clearTimeout(timer);
  }, [page, perPage, search, estado, tipoOperacion, anio, mes]);



  const openDetail = async (row: CuentaPorPagar) => {
    setError("");
    try { setDetail(await getCuentaPorPagar(row.id)); }
    catch (err: any) { setError(err?.response?.data?.message || "No se pudo cargar el detalle."); }
  };

  const selectorArchivo = useRef<HTMLInputElement>(null);
  const [constancia, setConstancia] = useState<File | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState("");
  const [errorArchivo, setErrorArchivo] = useState("");
  useEffect(() => {
    if (!constancia?.type.startsWith("image/")) {
      setVistaPrevia("");
      return;
    }
    const url = URL.createObjectURL(constancia);
    setVistaPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [constancia]);

  function adjuntar(archivo: File) {
    if (!["application/pdf", "image/jpeg", "image/png"].includes(archivo.type) ||
        !archivo.size || archivo.size > 10 * 1024 * 1024) {
      setErrorArchivo("Usa un PDF, JPG o PNG de hasta 10 MB.");
      return;
    }
    setErrorArchivo("");
    setPaymentError("");
    setConstancia(archivo);
  }

  useEffect(() => {
    if (!paying || saving) return;
    function pegar(evento: ClipboardEvent) {
      const imagen = Array.from(evento.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (!imagen) return;
      evento.preventDefault();
      adjuntar(new File([imagen], "captura-" + Date.now() + (imagen.type === "image/jpeg" ? ".jpg" : ".png"), { type: imagen.type }));
    }
    document.addEventListener("paste", pegar);
    return () => document.removeEventListener("paste", pegar);
  }, [paying, saving]);

  const openPayment = (row: CuentaPorPagar) => {
    setConstancia(null);
    setErrorArchivo("");
    setPaymentError("");
    setAsignaciones([]); setPaying(row);
    setMonto(Number(row.saldo).toFixed(2));
    setReferencia("");
    setMetodoPago(["efectivo_dev", "tarjeta_dev"].includes(row.condicion_pago || "") ? String(row.condicion_pago) : "transferencia");
    setPagadoPor("");
    setMontoDesembolsado("");
    setNumeroCuotas("1");
    setIdempotencyKey(`pago-ui-${row.id}-${crypto.randomUUID()}`);
    setPaymentCurrency(String(row.moneda?.id || 1)); setExchangeRate("1");
  };

  const [paymentError, setPaymentError] = useState("");
  const personal = metodoPago === "efectivo_dev" || metodoPago === "tarjeta_dev";
  const cuentaMoneda = Number(paying?.moneda?.id || 1);
  const convertir = Number(paymentCurrency) !== cuentaMoneda;
  const simbolo = paying?.moneda?.simbolo || (cuentaMoneda === 2 ? "$" : "S/");
  const simboloPago = paymentCurrency === "2" ? "$" : "S/";
  const amount = Number(monto);
  const balance = Number(paying?.saldo || 0);
  const aplicado = Math.round(amount * (convertir ? Number(exchangeRate) : 1) * 100) / 100;
  const desembolso = montoDesembolsado ? Number(montoDesembolsado) : amount;
  const diferencia = Math.round((balance - aplicado) * 100) / 100;
  const control = "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
  const validacion = () => {
    if (!(balance > 0)) return "Esta cuenta no tiene saldo pendiente.";
    if (convertir && !(Number(exchangeRate) > 0)) return "Ingresa el tipo de cambio para convertir el pago.";
    if (!Number.isFinite(aplicado) || aplicado <= 0 || diferencia < 0) return "El importe aplicado debe ser mayor a cero y no superar el saldo pendiente.";
    if (personal && (!Number.isFinite(desembolso) || desembolso < amount)) return "El desembolso debe cubrir el monto del pago.";
    if (metodoPago === "tarjeta_dev" && (!Number.isInteger(Number(numeroCuotas)) || Number(numeroCuotas) < 1 || Number(numeroCuotas) > 120)) return "Indica entre 1 y 120 cuotas de tarjeta.";
    if (asignaciones.length && Math.round(asignaciones.reduce((sum, a) => sum + a.monto, 0) * 100) !== Math.round(aplicado * 100)) return "La suma de las cuotas debe coincidir con el importe aplicado.";
    return "";
  };
  const avisoPago = validacion();

  const savePayment = async () => {
    if (!paying || saving || errorArchivo || avisoPago || (personal && !pagadoPor.trim())) return;
    setSaving(true);
    setPaymentError("");
    setSuccess("");
    try {
      await registrarPago(paying.id, {
        asignaciones_cuotas: asignaciones,
        monto: amount,
        metodo_pago: metodoPago,
        constancia: constancia ?? undefined,
        pagado_por: personal ? pagadoPor.trim() : undefined,
        monto_desembolsado: personal ? desembolso : undefined,
        numero_cuotas: metodoPago === "tarjeta_dev" ? Number(numeroCuotas) : undefined,
        referencia,
        idempotency_key: idempotencyKey,
        moneda_id: Number(paymentCurrency),
        tipo_cambio: convertir ? Number(exchangeRate) : 1,
      });
      setConstancia(null); setPaying(null);
      setMonto("");
      setReferencia("");
      setSuccess("Pago registrado correctamente. La CxP fue actualizada.");
      await fetchRows();
    } catch (err: any) {
      setPaymentError(err?.response?.data?.message || Object.values(err?.response?.data?.errors || {})?.flat()?.[0]?.toString() || "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  };

  const dialogoSeguimiento = useRef<HTMLDialogElement>(null);
  const [errorSeguimiento, setErrorSeguimiento] = useState("");
  const seguimientoId = tracking?.id;
  useEffect(() => {
    if (!seguimientoId) return;
    const modal = dialogoSeguimiento.current;
    modal?.showModal();
    return () => modal?.close();
  }, [seguimientoId]);

  const campoSeguimiento = "mt-1.5 block h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm";
  const abrirSeguimiento = (cuenta: CuentaPorPagar) => {
    setErrorSeguimiento("");
    setTracking(cuenta);
    setTrackingForm({
      estado_operativo: cuenta.estado_operativo || "registrado",
      condicion_pago: cuenta.condicion_pago || cuenta.comprobante?.condicion_pago || "contado",
      fecha_estimada_pago: cuenta.fecha_estimada_pago?.slice(0, 10) || "",
      detraccion_monto_programado: String(cuenta.detraccion_monto_programado ?? ""),
      detraccion_fecha_programada: cuenta.detraccion_fecha_programada?.slice(0, 10) || "",
    });
  };

  const saveTracking = async () => {
    if (!tracking || saving) return;
    setSaving(true);
    setErrorSeguimiento("");
    try { await actualizarSeguimientoCuentaPorPagar(tracking.id, trackingForm); setTracking(null); await fetchRows(); }
    catch (err: any) { setErrorSeguimiento(err?.response?.data?.message || "No se pudo actualizar el seguimiento."); }
    finally { setSaving(false); }
  };

  const saveExtension = async () => {
    if (!extending || !extensionForm.fecha_nueva || extensionForm.motivo.trim().length < 5) { setError("Indica la nueva fecha y un motivo de al menos 5 caracteres."); return; }
    setSaving(true); setError("");
    try { await ampliarVencimientoCuentaPorPagar(extending.id, extensionForm); setExtending(null); await fetchRows(); }
    catch (err: any) { setError(err?.response?.data?.message || Object.values(err?.response?.data?.errors || {})?.flat()?.[0]?.toString() || "No se pudo ampliar el vencimiento."); }
    finally { setSaving(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-3 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap gap-3 text-sm">
          <label>Año de emisión <select value={anio} onChange={(event) => { setAnio(event.target.value); setPage(1); }} className="rounded-lg border px-3 py-2">
            <option value="">Todos los años</option>
            {Array.from({ length: new Date().getFullYear() - 1999 }, (_, indice) => new Date().getFullYear() - indice).map((valor) => <option key={valor}>{valor}</option>)}
          </select></label>
          <label>Mes <select value={mes} onChange={(event) => { setMes(event.target.value); setPage(1); }} className="rounded-lg border px-3 py-2">
            <option value="">Todos los meses</option>
            {Array.from({ length: 12 }, (_, indice) => <option key={indice} value={indice + 1}>{new Date(2000, indice, 1).toLocaleString("es-PE", { month: "long" })}</option>)}
          </select></label>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase text-blue-700">Contabilidad</p>
          <h1 className="text-2xl font-bold text-slate-900">Compras</h1>
          <p className="text-sm text-slate-500">Control de facturas de proveedor, saldos y pagos parciales.</p>
        </div>
        <div className="flex gap-2 rounded-2xl border bg-white p-2">{[["compra", "Compras"], ["gasto", "Gastos"]].map(([value, label]) => <button key={value} onClick={() => { setTipoOperacion(value); setPage(1); }} className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold ${tipoOperacion === value ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{label}</button>)}</div>
        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {success && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_160px_120px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar proveedor o comprobante" className="w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm" /></div>
          <select value={estado} onChange={(e) => { setEstado(e.target.value); setPage(1); }} className="rounded-xl border px-3 py-2.5 text-sm">{estados.map((item) => <option key={item} value={item}>{labelize(item)}</option>)}</select>
          <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className="rounded-xl border px-3 py-2.5 text-sm">{perPageOptions.map((item) => <option key={item} value={item}>{item} filas</option>)}</select>
        </div>
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-[1040px] w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Comprobante</th><th className="px-4 py-3">Proveedor</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Pagado</th><th className="px-4 py-3">Saldo</th><th className="px-4 py-3">Vencimiento / retraso</th><th className="px-4 py-3">Estado</th><th className="sticky right-0 bg-slate-100 px-4 py-3 text-right">Acciones</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500"><Loader2 className="mx-auto mb-2 animate-spin" />Cargando...</td></tr> : rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No hay cuentas que coincidan con los filtros.</td></tr> : rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold">{row.tipo_cuenta === "devolucion" ? `DEV-${row.id}` : row.comprobante ? `${row.comprobante.serie}-${row.comprobante.numero}` : row.compra?.numero || `CxP #${row.id}`} {row.tipo_cuenta === "devolucion" ? <span className="mt-1 block w-fit rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Devolución pendiente</span> : !row.comprobante && <span className="mt-1 block w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Sin comprobante</span>}</td><td className="px-4 py-3">{row.beneficiario || row.proveedor?.nombre || row.comprobante?.emisor_nombre || "-"}{row.tipo_cuenta === "devolucion" && <span className="mt-1 block text-[11px] text-slate-500">Comisión: {money(row.comision_origen, row.moneda?.simbolo || "S/")}{row.numero_cuotas ? ` · ${row.numero_cuotas} cuotas` : ""}</span>}</td><td className="px-4 py-3">{money(row.total, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3">{money(row.monto_pagado, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3 font-semibold">{money(row.saldo, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3"><div className="font-medium text-slate-700">{row.fecha_vencimiento ? formatDate(row.fecha_vencimiento) : "Pendiente de definir"}{row.fecha_estimada_pago && row.fecha_estimada_pago !== row.fecha_vencimiento && <span className="block text-xs">Pago estimado {formatDate(row.fecha_estimada_pago)}</span>}</div><span className={`text-[11px] ${(row.dias_retraso || 0) > 0 ? "font-semibold text-red-600" : "text-slate-500"}`}>{row.dias_retraso || 0} días de retraso</span></td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{labelize(row.estado)}</span><span className="mt-1 block text-[11px] text-slate-500">{labelize(row.estado_operativo)} · {labelize(row.condicion_pago)}</span></td>
                    <td className="sticky right-0 bg-white px-4 py-3"><div className="flex justify-end gap-2">{puedeVerTransferencias && row.tipo_cuenta !== "devolucion" && (
                      <button type="button" onClick={() => setTransferencia(row)}
                        title={!row.comprobante ? "Se necesita un comprobante vinculado" : "Ver transferencia y solicitudes"}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">
                        <ArrowLeftRight size={15} />{tipoOperacion === "compra" ? "Pasar a Gastos" : "Pasar a Compras"}
                      </button>
                    )}
                    <button aria-label="Ver detalle" title="Ver detalle" onClick={() => openDetail(row)} className="rounded-lg bg-slate-100 p-2"><Eye size={16} /></button>{canWrite && <button title="Seguimiento" onClick={() => abrirSeguimiento(row)} className="rounded-lg bg-blue-50 p-2 text-blue-700"><Pencil size={16} /></button>}{canManageCheques && tipoOperacion === "compra" && Boolean(row.proveedor?.tiene_credito) && !["pagada", "anulada"].includes(row.estado) && (row.cheques || []).some((cheque) => !["anulado", "devuelto"].includes(cheque.estado)) ? <button aria-label="Cheque vinculado" title={`Cheque ${(row.cheques || []).find((cheque) => !["anulado", "devuelto"].includes(cheque.estado))?.numero || "vinculado"}`} onClick={() => navigate("/contabilidad/cheques")} className="rounded-lg bg-violet-600 p-2 text-white"><Landmark size={16} /></button> : canManageCheques && tipoOperacion === "compra" && Boolean(row.proveedor?.tiene_credito) && !["pagada", "anulada"].includes(row.estado) && <button aria-label="Enlazar cheque" title="Enlazar cheque opcional" onClick={() => navigate(`/contabilidad/cheques?cuenta_por_pagar_id=${row.id}`)} className="rounded-lg bg-violet-50 p-2 text-violet-700"><Landmark size={16} /></button>}{canWrite && !row.cheques?.some((cheque) => ["registrado", "entregado"].includes(cheque.estado)) && !["pagada", "anulada"].includes(row.estado) && <button disabled={!(Number(row.saldo) > 0)} aria-label="Registrar pago" title={Number(row.saldo) > 0 ? "Registrar pago" : "Sin saldo pendiente"} onClick={() => openPayment(row)} className="rounded-lg bg-emerald-50 p-2 text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"><HandCoins size={16} /></button>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-500"><span>Total: {total}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button><span className="px-2 py-1">{page}/{lastPage}</span><button disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button></div></div>
        </div>
      </div>
      {transferencia && (
        <Modal title="Transferencia entre Compras y Gastos" onClose={() => setTransferencia(null)}>
          {!transferencia.comprobante ? (
            <div className="space-y-3">
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                {transferencia.compra?.numero || "Esta cuenta"} aún no tiene comprobante vinculado. Registra y vincula la factura del proveedor en Comprobantes para solicitar la transferencia.
              </p>
              <button type="button" onClick={() => navigate("/contabilidad/comprobantes")} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Ir a Comprobantes</button>
            </div>
          ) : (
            <TransferenciasComprobante key={transferencia.comprobante.id}
              comprobante={{ ...transferencia.comprobante, cuenta_por_pagar_id: transferencia.id }}
              alCambiar={() => {
                setTransferencia(null);
                setSuccess("Transferencia aprobada. Consulta el comprobante en " + (tipoOperacion === "compra" ? "Gastos." : "Compras."));
                void fetchRows();
              }} />
          )}
        </Modal>
      )}
      {paying && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/50 p-2 backdrop-blur-sm sm:p-5">
          <form role="dialog" aria-modal="true" aria-labelledby="titulo-pago"
            onSubmit={(e) => { e.preventDefault(); void savePayment(); }}
            className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white text-sm text-slate-900 shadow-2xl">
            <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
              <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><HandCoins size={22} /></span>
              <div className="min-w-0 flex-1">
                <h2 id="titulo-pago" className="text-lg font-bold">Registrar pago</h2>
                <p className="break-words text-slate-600">
                  {paying.beneficiario || paying.proveedor?.nombre || paying.comprobante?.emisor_nombre || "Cuenta por pagar"}
                  {" · "}{paying.comprobante ? [paying.comprobante.serie, paying.comprobante.numero].filter(Boolean).join("-") : paying.compra?.numero || "CxP #" + paying.id}
                </p>
              </div>
              <button type="button" aria-label="Cerrar" disabled={saving} onClick={() => setPaying(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><XCircle size={22} /></button>
            </header>
            <div className="shrink-0 border-b border-blue-100 bg-blue-50/60 px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <input ref={selectorArchivo} type="file" hidden disabled={saving} accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    const archivo = e.currentTarget.files?.[0];
                    if (archivo) adjuntar(archivo);
                    e.currentTarget.value = "";
                  }} />
                <button type="button" disabled={saving} onClick={() => selectorArchivo.current?.click()}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-blue-300 bg-white px-3 py-2 font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                  <Paperclip size={16} />{constancia ? "Cambiar constancia" : "Subir constancia"}
                </button>
                {constancia ? <div className="flex min-w-0 flex-1 items-center gap-2">
                  {vistaPrevia && <img src={vistaPrevia} alt="Constancia de pago" className="h-12 w-14 rounded border bg-white object-contain" />}
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold" title={constancia.name}>{constancia.name}</p>
                    <p className="text-xs text-slate-600">{Math.ceil(constancia.size / 1024)} KB · Se adjuntará al guardar</p></div>
                  <button type="button" disabled={saving} aria-label="Quitar constancia" className="rounded-lg p-2 text-red-700 hover:bg-red-50"
                    onClick={() => { setConstancia(null); setErrorArchivo(""); }}><Trash2 size={17} /></button>
                </div> : <div className="flex items-center gap-2 text-xs text-slate-600">
                  <ClipboardPaste size={17} />
                  <p>O pega una captura con <strong>Ctrl + V</strong><br />PDF, JPG o PNG · Hasta 10 MB · Opcional</p>
                </div>}
              </div>
              {errorArchivo && <p role="alert" className="mt-1 text-sm text-red-700">{errorArchivo} <button type="button" className="underline" onClick={() => setErrorArchivo("")}>Descartar intento</button></p>}
            </div>
            <fieldset disabled={saving} className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-blue-50 p-4 text-blue-950">
                <div>Saldo pendiente<p className="mt-1 text-lg font-bold tabular-nums">{money(balance, simbolo)}</p></div>
                <div className="border-l border-blue-200 pl-4" aria-live="polite">Saldo después del pago
                  <p className="mt-1 text-lg font-bold tabular-nums">{aplicado > 0 && diferencia >= 0 ? money(diferencia, simbolo) : "—"}</p>
                </div>
              </div>
              <section className="space-y-3">
                <h3 className="font-bold">¿Cuánto vas a pagar?</h3>
                <div className="grid grid-cols-2 gap-3">
                  <label className="font-medium">Monto del pago
                    <input required type="text" inputMode="decimal" value={formatoImporte(monto)} onChange={(e) => editarImporte(e.currentTarget, setMonto)} className={control} />
                  </label>
                  <label className="font-medium">Moneda del pago
                    <select value={paymentCurrency} onChange={(e) => {
                      setPaymentCurrency(e.target.value);
                      setExchangeRate("");
                      setMontoDesembolsado("");
                    }} className={control}>
                      <option value="1">Soles (PEN)</option><option value="2">Dólares (USD)</option>
                    </select>
                  </label>
                </div>
                {convertir && <div className="grid items-end gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                  <label className="font-medium">Tipo de cambio
                    <input type="number" required min="0.000001" step="0.000001" placeholder="Ingresa la tasa" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className={control} />
                  </label>
                  <p className="text-sm text-slate-600">1 {paymentCurrency === "2" ? "USD" : "PEN"} en {cuentaMoneda === 2 ? "USD" : "PEN"}<strong className="block text-slate-900">Se aplicará {money(aplicado, simbolo)}</strong></p>
                </div>}
              </section>
              <section className="space-y-3">
                <h3 className="font-bold">¿Quién realizó el pago?</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { nombre: "La empresa", ayuda: "Fondos de la empresa", propio: false, Icono: Building2 },
                    { nombre: "Otra persona", ayuda: "Genera una devolución", propio: true, Icono: UserRound },
                  ].filter((opcion) => !opcion.propio || paying.tipo_cuenta !== "devolucion").map(({nombre, ayuda, propio, Icono}) =>
                    <button key={nombre} type="button" aria-pressed={personal === propio} onClick={() => { if (personal !== propio) setMetodoPago(propio ? "efectivo_dev" : "transferencia"); }}
                      className={"flex items-center gap-2 rounded-xl border p-3 text-left " + (personal === propio ? "border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600" : "border-slate-200 hover:bg-slate-50")}>
                      <Icono className="hidden shrink-0 sm:block" size={20} />
                      <span className="font-semibold">{nombre}<span className="block text-xs font-normal">{ayuda}</span></span>
                    </button>)}
                </div>
                {personal ? <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="grid grid-cols-2 gap-2">
                    {[{id:"efectivo_dev", texto:"Efectivo", Icono:Banknote}, {id:"tarjeta_dev", texto:"Tarjeta de crédito", Icono:CreditCard}].map(({id, texto, Icono}) =>
                      <button type="button" key={id} aria-pressed={metodoPago === id} onClick={() => setMetodoPago(id)}
                        className={"flex items-center justify-center gap-2 rounded-lg border px-2 py-2 font-semibold " + (metodoPago === id ? "border-blue-700 bg-blue-700 text-white" : "bg-white")}>
                        <Icono size={17} />{texto}
                      </button>)}
                  </div>
                  <label className="block font-medium">¿A quién se le devolverá el dinero?
                    <input required value={pagadoPor} onChange={(e) => setPagadoPor(e.target.value)} className={control} placeholder="Nombre y apellido de quien pagó" />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <label className="min-w-40 flex-1 font-medium">Total desembolsado ({simboloPago})
                      <input type="text" inputMode="decimal" value={formatoImporte(montoDesembolsado)} placeholder={formatoImporte(Number(monto || 0).toFixed(2))} onChange={(e) => editarImporte(e.currentTarget, setMontoDesembolsado)} className={control} />
                    </label>
                    {metodoPago === "tarjeta_dev" && <label className="font-medium">Cuotas de la tarjeta
                      <input type="number" required min="1" max="120" value={numeroCuotas} onChange={(e) => setNumeroCuotas(e.target.value)} className={control} />
                    </label>}
                  </div>
                  <p className="text-xs text-slate-700">Si dejas el campo vacío, se usará el monto del pago. Si hubo comisión, inclúyela en el total. Solo el monto del pago reduce el saldo de esta cuenta.</p>
                  {desembolso >= amount && amount > 0 && <div className="border-t border-amber-200 pt-3 text-amber-950">
                    <p className="flex justify-between gap-2">Comisión <span>{money(desembolso - amount, simboloPago)}</span></p>
                    <p className="mt-1 flex flex-wrap justify-between gap-2 font-bold"><span className="break-all">Devolución a {pagadoPor.trim() || "quien pagó"}</span>{money(desembolso, simboloPago)}</p>
                    <p className="mt-1 text-xs">Al guardar se creará una cuenta por pagar por este importe.</p>
                  </div>}
                </div> : <label className="block font-medium">Método de pago
                  <select value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)} className={control}>
                    <option value="transferencia">Transferencia bancaria</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="deposito">Depósito bancario</option>
                    <option value="otro">Otro</option>
                  </select>
                </label>}
                <label className="block font-medium">Referencia <span className="font-normal text-slate-500">(opcional)</span>
                  <input maxLength={120} value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="N.º de operación o comprobante de pago" className={control} />
                </label>
              </section>
              <CuotasFinancieras key={paying.id} tipo="pagar" id={paying.id} saldo={balance} alAsignar={setAsignaciones} />
            </fieldset>
            <footer className="space-y-2 border-t border-slate-200 bg-white px-5 py-3">
              {(paymentError || avisoPago) && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">{paymentError || avisoPago}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setPaying(null)} className="rounded-xl border px-4 py-2.5 font-semibold">Cancelar</button>
                <button disabled={saving || Boolean(errorArchivo) || Boolean(avisoPago) || (personal && !pagadoPor.trim())} className="rounded-xl bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                  {saving ? "Guardando…" : personal ? "Registrar pago y devolución" : "Guardar pago"}
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}
      {detail && (
        <DetalleCuentaPorPagar
          key={detail.id}
          cuenta={detail}
          editable={canWrite}
          cerrar={() => setDetail(null)}
          registrarCheque={canManageCheques && detail.proveedor?.tiene_credito && !["pagada", "anulada"].includes(detail.estado)
            ? () => navigate("/contabilidad/cheques?cuenta_por_pagar_id=" + detail.id)
            : undefined}
        />
      )}
      {tracking && (
        <dialog ref={dialogoSeguimiento} aria-labelledby="titulo-seguimiento-compra"
          onCancel={(e) => { e.preventDefault(); if (!saving) setTracking(null); }}
          className="fixed inset-0 m-auto max-h-[94dvh] w-[95vw] max-w-2xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
          <form className="flex max-h-[94dvh] min-w-0 flex-col" onSubmit={(e) => { e.preventDefault(); void saveTracking(); }}>
            <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
              <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><ReceiptText size={23} /></span>
              <div className="min-w-0 flex-1">
                <h2 id="titulo-seguimiento-compra" className="text-lg font-bold">Seguimiento de {tipoOperacion === "gasto" ? "gasto" : "compra"}</h2>
                <p className="break-words text-slate-600">
                  <strong>{[tracking.comprobante?.serie, tracking.comprobante?.numero].filter(Boolean).join("-") || tracking.compra?.numero || "CxP #" + tracking.id}</strong>
                  {" · "}{tracking.beneficiario || tracking.proveedor?.nombre || tracking.compra?.proveedor?.nombre || tracking.comprobante?.emisor_nombre || "Sin proveedor"}
                </p>
              </div>
              <button type="button" aria-label="Cerrar seguimiento" disabled={saving} onClick={() => setTracking(null)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
            </header>
            <div className="min-h-0 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5">
              <fieldset disabled={saving} className="min-w-0 space-y-4">
                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950 sm:p-4">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium sm:text-sm">Saldo por pagar</dt>
                    <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-xl">{money(tracking.saldo, tracking.moneda?.simbolo || tracking.moneda?.codigo || "S/")}</dd>
                  </div>
                  <div className="min-w-0 border-l border-blue-200 pl-3 sm:pl-5">
                    <dt className="text-xs font-medium sm:text-sm">Vencimiento actual</dt>
                    <dd className={"mt-1 text-lg font-bold tabular-nums sm:text-xl " + (tracking.estado === "vencida" ? "text-red-700" : "")}>
                      {tracking.fecha_vencimiento?.slice(0, 10).split("-").reverse().join("/") || "Sin definir"}
                    </dd>
                  </div>
                </dl>
                <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                  <h3 className="flex items-center gap-2 font-bold"><CalendarClock size={18} className="text-blue-700" />Programación del pago</h3>
                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 font-medium">Estado operativo
                      <select value={trackingForm.estado_operativo} onChange={(e) => setTrackingForm((f) => ({ ...f, estado_operativo: e.target.value }))} className={campoSeguimiento}>
                        {["registrado", "observado", "programado_para_pago", "reprogramacion_pago", "vencido", "cancelado"].map((v) =>
                          <option key={v} value={v}>{v === "reprogramacion_pago" ? "Reprogramación de pago" : labelize(v)}</option>)}
                      </select>
                    </label>
                    <label className="min-w-0 font-medium">Condición de pago
                      <select value={trackingForm.condicion_pago} onChange={(e) => setTrackingForm((f) => ({ ...f, condicion_pago: e.target.value }))} className={campoSeguimiento}>
                        {condicionesPago.map((v) => <option key={v} value={v}>{labelize(v).replace("Credito", "Crédito").replace("Dias", "días").replace("Dev", "· Devolución")}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-2">
                    <label className="min-w-0 font-medium">Fecha estimada de pago
                      <input type="date" value={trackingForm.fecha_estimada_pago} onChange={(e) => setTrackingForm((f) => ({ ...f, fecha_estimada_pago: e.target.value }))} className={campoSeguimiento} />
                    </label>
                    <button type="button" onClick={() => {
                      setExtending(tracking);
                      setExtensionForm({ fecha_nueva: (tracking.fecha_estimada_pago || tracking.fecha_vencimiento || "").slice(0, 10), motivo: "" });
                      setTracking(null);
                    }} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 font-semibold text-violet-800 hover:bg-violet-100">
                      <CalendarClock size={17} />Ampliar vencimiento
                    </button>
                  </div>
                  <p className="text-xs leading-5 text-slate-600">La fecha estimada indica cuándo planeas pagar. Si el proveedor aprobó una prórroga, usa «Ampliar vencimiento».</p>
                </section>
                <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                  <h3 className="flex flex-wrap items-center gap-2 font-bold"><Landmark size={18} className="text-blue-700" />Detracción <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">Opcional</span></h3>
                  <p className="mb-3 mt-1 text-xs leading-5 text-slate-600">Si corresponde, indica el importe y la fecha prevista del depósito en el Banco de la Nación.</p>
                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 font-medium">Monto programado
                      <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={trackingForm.detraccion_monto_programado} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_monto_programado: e.target.value }))} className={campoSeguimiento} />
                    </label>
                    <label className="min-w-0 font-medium">Fecha de depósito
                      <input type="date" value={trackingForm.detraccion_fecha_programada} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_fecha_programada: e.target.value }))} className={campoSeguimiento} />
                    </label>
                  </div>
                </section>
              </fieldset>
            </div>
            <footer className="max-h-[35dvh] shrink-0 space-y-2 overflow-y-auto border-t border-slate-200 bg-white p-3 sm:px-6">
              {errorSeguimiento && <p role="alert" className="break-words rounded-lg bg-red-50 p-2 text-red-800">{errorSeguimiento}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setTracking(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold hover:bg-slate-50">Cancelar</button>
                <button type="submit" disabled={saving} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:flex-none sm:px-5">
                  {saving ? <Loader2 size={17} className="animate-spin" /> : <Pencil size={16} className="hidden sm:block" />}
                  {saving ? "Guardando…" : "Guardar seguimiento"}
                </button>
              </div>
            </footer>
          </form>
        </dialog>
      )}
      {extending && <Modal title="Ampliar vencimiento" onClose={() => setExtending(null)}><div className="space-y-3"><div className="rounded-xl bg-slate-50 p-3 text-sm">Vencimiento actual: <strong>{formatDate(extending.fecha_vencimiento)}</strong></div><label className="block text-sm font-medium">Nueva fecha<input type="date" min={new Date().toISOString().slice(0, 10)} value={extensionForm.fecha_nueva} onChange={(e) => setExtensionForm((f) => ({ ...f, fecha_nueva: e.target.value }))} className="mt-1 w-full rounded-xl border px-3 py-2" /></label><label className="block text-sm font-medium">Motivo de la ampliación<textarea value={extensionForm.motivo} onChange={(e) => setExtensionForm((f) => ({ ...f, motivo: e.target.value }))} rows={3} className="mt-1 w-full rounded-xl border px-3 py-2" placeholder="Ej.: proveedor aprobó una ampliación de 15 días" /></label>{(extending.prorrogas || []).length > 0 && <div className="rounded-xl border p-3"><p className="mb-2 text-sm font-semibold">Historial</p>{(extending.prorrogas || []).map((item) => <p key={item.id} className="text-xs text-slate-600">{formatDate(item.fecha_anterior)} → {formatDate(item.fecha_nueva)} · {item.motivo}</p>)}</div>}<button onClick={saveExtension} disabled={saving} className="w-full rounded-xl bg-violet-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">{saving ? "Guardando..." : "Confirmar ampliación"}</button></div></Modal>}

    </div>
  );
}

function DetalleCuentaPorPagar({ cuenta, editable, cerrar, registrarCheque }: {
  cuenta: CuentaPorPagar;
  editable: boolean;
  cerrar: () => void;
  registrarCheque?: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [seccion, setSeccion] = useState<"cuotas" | "pagos">("cuotas");
  useEffect(() => {
    const modal = dialogo.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  const devolucion = cuenta.tipo_cuenta === "devolucion";
  const proveedor = cuenta.beneficiario || cuenta.proveedor?.nombre || cuenta.compra?.proveedor?.nombre || cuenta.comprobante?.emisor_nombre;
  const documento = [cuenta.comprobante?.serie, cuenta.comprobante?.numero].filter(Boolean).join("-");
  const simbolo = cuenta.moneda?.simbolo || cuenta.moneda?.codigo || "S/";
  const vencida = cuenta.estado === "vencida";
  const fecha = (valor?: string | null) => valor ? valor.slice(0, 10).split("-").reverse().join("/") : "Sin definir";
  const colorEstado = vencida ? "bg-red-100 text-red-800" : cuenta.estado === "pagada"
    ? "bg-emerald-100 text-emerald-800" : cuenta.estado === "anulada" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-900";
  const calendario = cuenta.calendario_cuotas || [];
  const pagos = cuenta.pagos || [];

  return (
    <dialog ref={dialogo} aria-labelledby="titulo-detalle-cxp" onCancel={cerrar}
      className="fixed inset-0 m-auto max-h-[94dvh] w-[96vw] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[94dvh] min-w-0 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><ReceiptText size={23} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500">Cuenta por pagar #{cuenta.id}{devolucion && " · Devolución"}</p>
            <h2 id="titulo-detalle-cxp" className="break-words text-lg font-bold sm:text-xl">{proveedor || (devolucion ? "Beneficiario pendiente" : "Proveedor sin identificar")}</h2>
            <p className="break-words text-slate-600">
              {cuenta.compra?.numero && <strong className="mr-2">{cuenta.compra.numero}</strong>}
              {documento || (devolucion ? "DEV-" + cuenta.id : "Comprobante pendiente")}
            </p>
          </div>
          <button type="button" aria-label="Cerrar detalle de cuenta por pagar" onClick={cerrar}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={22} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="space-y-4 p-4 sm:px-6 sm:py-5">
            <dl className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <dt className="font-medium">Saldo por pagar</dt>
                  <dd className="mt-1 break-words text-2xl font-bold tabular-nums sm:text-3xl">{money(cuenta.saldo, simbolo)}</dd>
                </div>
                <div className="text-right">
                  <dt className="sr-only">Estado financiero</dt>
                  <dd className={"inline-block rounded-full px-3 py-1 text-xs font-bold " + colorEstado}>{labelize(cuenta.estado)}</dd>
                  {vencida && Number(cuenta.dias_retraso) > 0 && <dd className="mt-1 text-xs font-semibold text-red-700">{cuenta.dias_retraso} {Number(cuenta.dias_retraso) === 1 ? "día de retraso" : "días de retraso"}</dd>}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-blue-200 pt-3">
                <div><dt className="text-xs">Importe total</dt><dd className="mt-1 break-words font-semibold tabular-nums">{money(cuenta.total, simbolo)}</dd></div>
                <div><dt className="text-xs">Importe pagado</dt><dd className="mt-1 break-words font-semibold tabular-nums">{money(cuenta.monto_pagado, simbolo)}</dd></div>
              </div>
            </dl>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Emisión", fecha(cuenta.fecha_emision || cuenta.comprobante?.fecha_emision)],
                ["Vencimiento", fecha(cuenta.fecha_vencimiento)],
                ["Condición de pago", labelize(cuenta.condicion_pago || cuenta.comprobante?.condicion_pago || "Sin definir")],
                ["Moneda", cuenta.moneda?.codigo || simbolo],
              ].map(([campo, valor]) => (
                <div key={campo} className="min-w-0">
                  <dt className="text-xs text-slate-500">{campo}</dt>
                  <dd className={"mt-1 break-words font-semibold " + (campo === "Vencimiento" && vencida ? "text-red-700" : "")}>{valor}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div role="group" aria-label="Información de la cuenta por pagar" className="sticky top-0 z-10 grid grid-cols-2 border-b border-slate-200 bg-white px-2 sm:px-6">
            {([
              ["cuotas", "Cuotas", CalendarClock],
              ["pagos", "Historial de pagos", History],
            ] as const).map(([id, titulo, Icono]) => (
              <button key={id} type="button" aria-pressed={seccion === id} onClick={() => setSeccion(id)}
                className={"flex min-h-11 items-center justify-center gap-2 border-b-2 py-2 text-xs font-semibold sm:text-sm " +
                  (seccion === id ? "border-blue-700 text-blue-700" : "border-transparent text-slate-600 hover:bg-slate-50")}>
                <Icono className="hidden sm:block" size={17} />{titulo}
                {id === "pagos" && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{pagos.length}</span>}
              </button>
            ))}
          </div>
          <div className="min-w-0 bg-slate-50 p-3 sm:px-6 sm:py-4">
            <div hidden={seccion !== "cuotas"} className="min-w-0 space-y-3">
              {calendario.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="font-bold">Calendario de devolución</h3>
                  <p className="mb-2 mt-1 text-xs text-slate-600">Los pagos anteriores no están asignados a estas cuotas.</p>
                  {calendario.map((cuota) => (
                    <div key={cuota.numero} className="flex flex-wrap justify-between gap-2 border-t py-2">
                      <span>Cuota {cuota.numero} · {fecha(cuota.vencimiento)}</span>
                      <strong className="tabular-nums">{money(cuota.importe, simbolo)}</strong>
                    </div>
                  ))}
                </section>
              )}
              <div className="min-w-0 rounded-xl bg-white">
                <CuotasFinancieras tipo="pagar" id={cuenta.id} saldo={Number(cuenta.saldo)} editable={editable} />
              </div>
            </div>
            <div hidden={seccion !== "pagos"} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 [overflow-wrap:anywhere]">
              <HistorialFinanciero movimientos={pagos} tipo="pagos" editable={editable} />
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 bg-white p-3 sm:px-6">
          <button type="button" onClick={cerrar} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold hover:bg-slate-50">Cerrar</button>
          {registrarCheque && <button type="button" onClick={registrarCheque}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800">
            <Landmark size={17} />Registrar cheque
          </button>}
        </footer>
      </div>
    </dialog>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button onClick={onClose}><XCircle /></button></div>{children}</div></div>;
}
