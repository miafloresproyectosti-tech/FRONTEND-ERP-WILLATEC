import HistorialFinanciero from "../components/contabilidad/HistorialFinanciero";
import CuotasFinancieras, { type AsignacionCuota } from "../components/contabilidad/CuotasFinancieras";
import EstimacionSunat from "../components/contabilidad/EstimacionSunat";
import ConfiguracionCobranza from "../components/contabilidad/ConfiguracionCobranza";
import { useEffect, useRef, useState } from "react";
import { Paperclip, Trash2, ReceiptText, CalendarDays, Mail, History, X, Eye, HandCoins, Loader2, Pencil, Search, Save, Landmark } from "lucide-react";
import { useAuth } from "../AuthContext";

import {
  getCuentaPorCobrar,
  getCuentasPorCobrar,
  registrarCobro,
  ampliarPlazoCobro,
  actualizarSeguimientoCuentaPorCobrar,
  type CuentaPorCobrar,
} from "../services/contabilidad.service";

const estados = ["todos", "pendiente", "parcial", "cobrada", "vencida", "anulada"];
const perPageOptions = [5, 10, 25, 50, 100];
const labelize = (value?: string | null) => (value || "-").replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
const money = (value: unknown, symbol = "S/") => `${symbol} ${Number(value || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CuentasPorCobrar() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("contabilidad.cxc") || hasPermission("contabilidad");
  const [rows, setRows] = useState<CuentaPorCobrar[]>([]);
  const [detail, setDetail] = useState<CuentaPorCobrar | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [estado, setEstado] = useState("todos");
  const [page, setPage] = useState(1);
  const [asignaciones, setAsignaciones] = useState<AsignacionCuota[]>([]);
  const [anio, setAnio] = useState("");
  const [mes, setMes] = useState("");
  const [perPage, setPerPage] = useState(10);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [collecting, setCollecting] = useState<CuentaPorCobrar | null>(null);
  const [monto, setMonto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [collectionCurrency, setCollectionCurrency] = useState("1");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [tracking, setTracking] = useState<CuentaPorCobrar | null>(null);
  const [errorSeguimiento, setErrorSeguimiento] = useState("");
  const dialogoSeguimiento = useRef<HTMLDialogElement>(null);
  const seguimientoId = tracking?.id;
  useEffect(() => {
    if (!seguimientoId) return;
    const modal = dialogoSeguimiento.current;
    modal?.showModal();
    return () => modal?.close();
  }, [seguimientoId]);

  const [trackingForm, setTrackingForm] = useState({ estado_operativo: "por_validar_factura", fecha_estimada_pago: "", detraccion_monto_programado: "", detraccion_fecha_programada: "" });
  const requestId = useRef(0);

  const fetchRows = async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await getCuentasPorCobrar({ page, perPage, search, estado, anio, mes });
      if (currentRequest !== requestId.current) return;
      setRows(response.data);
      setLastPage(response.last_page);
      setTotal(response.total);
    } catch (err: any) {
      if (currentRequest !== requestId.current) return;
      setError(err?.response?.data?.message || "No se pudieron cargar las cuentas por cobrar.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(fetchRows, 250);
    return () => window.clearTimeout(timer);
  }, [page, perPage, search, estado, anio, mes]);

  const [vistaCobro, setVistaCobro] = useState<"cobro" | "plan" | "plazo">("cobro");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [avisoCobro, setAvisoCobro] = useState("");
  const [plan, setPlan] = useState<{ numero: number; vencimiento: string; saldo: number }[] | null>(null);
  const [cuotaPlazo, setCuotaPlazo] = useState("");
  const [fechaNueva, setFechaNueva] = useState("");
  const [motivo, setMotivo] = useState("");
  const [editandoPlan, setEditandoPlan] = useState(false);
  const [versionPlan, setVersionPlan] = useState(0);

  async function ampliar() {
    if (!collecting || saving || editandoPlan) return;
    setSaving(true);
    setAvisoCobro("");
    try {
      const actual = await ampliarPlazoCobro(collecting.id, fechaNueva, motivo.trim(), Number(cuotaPlazo) || undefined);
      setCollecting({ ...collecting, estado: actual.estado, fecha_vencimiento: actual.fecha_vencimiento });
      setAsignaciones([]);
      setPlan(null);
      setVersionPlan((valor) => valor + 1);
      setFechaNueva("");
      setMotivo("");
      setCuotaPlazo("");
      setVistaCobro("cobro");
      setAvisoCobro("Se amplió el plazo. El saldo sigue pendiente de cobro.");
      await fetchRows();
    } catch (err: any) {
      setAvisoCobro(err.response?.data?.message || "No se pudo ampliar el plazo.");
    } finally {
      setSaving(false);
    }
  }

  const dialogoCobro = useRef<HTMLDialogElement>(null);
  const scrollCobro = useRef<HTMLDivElement>(null);
  const cuentaId = collecting?.id;
  useEffect(() => {
    if (!cuentaId) return;
    const modal = dialogoCobro.current;
    modal?.showModal();
    return () => modal?.close();
  }, [cuentaId]);

  const monedaCuenta = Number(collecting?.moneda?.id || 1);
  const simboloCuenta = collecting?.moneda?.simbolo || (monedaCuenta === 2 ? "$" : "S/");
  const convertir = Number(collectionCurrency) !== monedaCuenta;
  const aplicado = Math.round(Number(monto) * (convertir ? Number(exchangeRate) : 1) * 100) / 100;
  const restante = Math.round((Number(collecting?.saldo) - aplicado) * 100) / 100;
  const asignado = asignaciones.reduce((suma, fila) => suma + Math.round(fila.monto * 100), 0) / 100;
  const campoCobro = "mt-1.5 block h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm";
  const errorMonto = !Number.isFinite(aplicado) || aplicado <= 0
    ? "Ingresa un monto y un tipo de cambio válidos."
    : restante < 0 ? "El importe supera el saldo pendiente."
    : plan?.length && Math.round(asignado * 100) !== Math.round(aplicado * 100)
      ? "Distribuye " + money(aplicado, simboloCuenta) + " entre las cuotas pendientes." : "";

  const saveCollection = async () => {
    if (!collecting || saving || editandoPlan) return;
    const amount = Number(monto);
    const balance = Number(collecting.saldo);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(aplicado) || aplicado <= 0 || aplicado > balance) {
      setAvisoCobro(`Ingresa un monto mayor a 0 y no superior al saldo (${money(balance, collecting.moneda?.simbolo || "S/")}).`);
      return;
    }
    setSaving(true);
    setAvisoCobro("");
    try {
      await registrarCobro(collecting.id, {
        asignaciones_cuotas: asignaciones,
        monto: Number(monto),
        referencia,
        constancia: archivo ?? undefined,
        idempotency_key: idempotencyKey,
        moneda_id: Number(collectionCurrency),
        tipo_cambio: Number(collectionCurrency) === Number(collecting.moneda?.id) ? 1 : Number(exchangeRate),
      });
      setCollecting(null);
      setMonto("");
      setReferencia("");
      await fetchRows();
    } catch (err: any) {
      setAvisoCobro(err?.response?.data?.message || Object.values(err?.response?.data?.errors || {})?.flat()?.[0]?.toString() || "No se pudo registrar el cobro.");
    } finally {
      setSaving(false);
    }
  };

  const saveTracking = async () => {
    if (!tracking || saving) return;
    setSaving(true);
    setErrorSeguimiento("");
    try { await actualizarSeguimientoCuentaPorCobrar(tracking.id, trackingForm); setTracking(null); await fetchRows(); }
    catch (err: any) { setErrorSeguimiento(err?.response?.data?.message || "No se pudo actualizar el seguimiento."); }
    finally { setSaving(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-3 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap gap-3 text-sm">
          {hasPermission("contabilidad") && <EstimacionSunat />}
          <label>Año de emisión <select value={anio} onChange={(event) => { setAnio(event.target.value); setPage(1); }} className="rounded-lg border px-3 py-2">
            <option value="">Todos los años</option>
            {Array.from({ length: new Date().getFullYear() - 1999 }, (_, indice) => new Date().getFullYear() - indice).map((valor) => <option key={valor}>{valor}</option>)}
          </select></label>
          <label>Mes <select value={mes} onChange={(event) => { setMes(event.target.value); setPage(1); }} className="rounded-lg border px-3 py-2">
            <option value="">Todos los meses</option>
            {Array.from({ length: 12 }, (_, indice) => <option key={indice} value={indice + 1}>{new Date(2000, indice, 1).toLocaleString("es-PE", { month: "long" })}</option>)}
          </select></label>
        </div>
        <div><p className="text-sm font-semibold uppercase text-blue-700">Contabilidad</p><h1 className="text-2xl font-bold text-slate-900">Ventas</h1><p className="text-sm text-slate-500">Control de facturas, fechas estimadas, saldos y cobros.</p></div>
        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_160px_120px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar cliente o comprobante" className="w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm" /></div>
          <select value={estado} onChange={(e) => { setEstado(e.target.value); setPage(1); }} className="rounded-xl border px-3 py-2.5 text-sm">{estados.map((item) => <option key={item} value={item}>{labelize(item)}</option>)}</select>
          <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className="rounded-xl border px-3 py-2.5 text-sm">{perPageOptions.map((item) => <option key={item} value={item}>{item} filas</option>)}</select>
        </div>
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="overflow-x-auto"><table className="min-w-[900px] w-full text-sm"><thead className="bg-slate-100 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Comprobante</th><th className="px-4 py-3">Cliente</th><th className="px-4 py-3">OC</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Cobrado</th><th className="px-4 py-3">Saldo</th><th className="px-4 py-3">Estado</th><th className="sticky right-0 bg-slate-100 px-4 py-3 text-right">Acciones</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500"><Loader2 className="mx-auto mb-2 animate-spin" />Cargando...</td></tr> : rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No hay cuentas que coincidan con los filtros.</td></tr> : rows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{row.comprobante?.serie}-{row.comprobante?.numero}</td><td className="px-4 py-3">{row.cliente?.nombre || row.comprobante?.receptor_nombre || "-"}</td><td className="px-4 py-3">{row.oc_recibida?.numero || "-"}</td><td className="px-4 py-3">{money(row.total, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3">{money(row.monto_cobrado, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3 font-semibold">{money(row.saldo, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{labelize(row.estado)}</span><span className="mt-1 block text-[11px] text-slate-500">{row.fecha_vencimiento ? `Vence ${row.fecha_vencimiento}` : "Vencimiento pendiente"} · {labelize(row.estado_operativo)} · {row.dias_retraso || 0} días</span></td><td className="sticky right-0 bg-white px-4 py-3"><div className="flex justify-end gap-2"><button aria-label="Ver detalle" title="Ver detalle" onClick={async () => { setError(""); try { setDetail(await getCuentaPorCobrar(row.id)); } catch (err: any) { setError(err?.response?.data?.message || "No se pudo cargar el detalle."); } }} className="rounded-lg bg-slate-100 p-2"><Eye size={16} /></button>{canWrite && <button title="Seguimiento" onClick={() => { setErrorSeguimiento(""); setTracking(row); setTrackingForm({ estado_operativo: row.estado_operativo || "por_validar_factura", fecha_estimada_pago: row.fecha_estimada_pago?.slice(0, 10) || "", detraccion_monto_programado: String(row.detraccion_monto_programado ?? ""), detraccion_fecha_programada: row.detraccion_fecha_programada?.slice(0, 10) || "" }); }} className="rounded-lg bg-blue-50 p-2 text-blue-700"><Pencil size={16} /></button>}{canWrite && !["cobrada", "anulada"].includes(row.estado) && <button aria-label="Registrar cobro" title="Registrar cobro" onClick={() => { setAvisoCobro(""); setVistaCobro("cobro"); setEditandoPlan(false); setArchivo(null); setPlan(null); setCuotaPlazo(""); setFechaNueva(""); setMotivo(""); setAsignaciones([]); setCollecting(row); setMonto(String(row.saldo || "")); setReferencia(""); setCollectionCurrency(String(row.moneda?.id || 1)); setExchangeRate("1"); setIdempotencyKey(`cobro-ui-${row.id}-${crypto.randomUUID()}`); }} className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><HandCoins size={16} /></button>}</div></td></tr>)}</tbody>
          </table></div><div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-500"><span>Total: {total}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button><span className="px-2 py-1">{page}/{lastPage}</span><button disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button></div></div>
        </div>
      </div>
      {detail && <DetalleVenta key={detail.id} cuenta={detail} editable={canWrite} cerrar={() => setDetail(null)} />}
      {collecting && (
        <dialog ref={dialogoCobro} aria-labelledby="titulo-cobro" onCancel={(e) => { e.preventDefault(); if (!saving) setCollecting(null); }}
          className="fixed inset-0 m-auto max-h-[94dvh] w-[96vw] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
          <div className="flex max-h-[94dvh] min-w-0 flex-col">
            <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
              <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><HandCoins size={23} /></span>
              <div className="min-w-0 flex-1">
                <h2 id="titulo-cobro" className="text-lg font-bold">Registrar cobro</h2>
                <p className="truncate text-slate-600">
                  <strong>{collecting.comprobante ? [collecting.comprobante.serie, collecting.comprobante.numero].filter(Boolean).join("-") : "CxC #" + collecting.id}</strong>
                  {" · "}{collecting.cliente?.nombre || collecting.comprobante?.receptor_nombre || "Cliente sin identificar"}
                </p>
              </div>
              <button type="button" disabled={saving} aria-label="Cerrar registro de cobro" onClick={() => setCollecting(null)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={22} /></button>
            </header>
            <div ref={scrollCobro} className="min-h-0 overflow-y-auto overscroll-contain">
              <div className="px-3 py-3 sm:px-6 sm:py-4">
                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950 sm:p-4">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium sm:text-sm">Saldo pendiente</dt>
                    <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-2xl">{money(collecting.saldo, simboloCuenta)}</dd>
                  </div>
                  <div className="min-w-0 border-l border-blue-200 pl-3 sm:pl-5" aria-live="polite">
                    <dt className="text-xs font-medium sm:text-sm">{vistaCobro === "cobro" ? "Saldo tras el cobro" : "Vencimiento actual"}</dt>
                    <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-2xl">
                      {vistaCobro === "cobro" ? aplicado > 0 && restante >= 0 ? money(restante, simboloCuenta) : "—"
                        : collecting.fecha_vencimiento?.slice(0,10).split("-").reverse().join("/") || "Sin definir"}
                    </dd>
                  </div>
                </dl>
              </div>
              <div role="group" aria-label="Operación de cobranza" className="sticky top-0 z-10 flex border-b border-slate-200 bg-white px-1 sm:px-6">
                {([
                  ["cobro", "Cobrar", HandCoins],
                  ["plan", plan?.length ? "Ver cuotas" : "Crear cuotas", CalendarDays],
                  ["plazo", "Ampliar plazo", History],
                ] as const).map(([id, nombre, Icono]) => (
                  <button key={id} type="button" disabled={saving || (editandoPlan && vistaCobro === "plan" && id !== "plan")}
                    aria-pressed={vistaCobro === id} onClick={() => { setVistaCobro(id); setAvisoCobro(""); if (scrollCobro.current) scrollCobro.current.scrollTop = 0; }}
                    className={"flex min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold disabled:opacity-50 sm:text-sm " +
                      (vistaCobro === id ? "border-blue-700 text-blue-700" : "border-transparent text-slate-600 hover:bg-slate-50")}>
                    <Icono size={16} className="hidden sm:block" />{nombre}
                  </button>
                ))}
              </div>
              <fieldset disabled={saving} className="min-w-0 space-y-4 bg-slate-50 p-3 sm:p-5">
                <div hidden={vistaCobro !== "cobro"} className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 font-semibold">Monto recibido
                      <input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={monto}
                        onChange={(e) => { setMonto(e.target.value); setAvisoCobro(""); }} className={campoCobro + " tabular-nums"} />
                    </label>
                    <label className="min-w-0 font-semibold">Moneda del cobro
                      <select value={collectionCurrency} onChange={(e) => { setCollectionCurrency(e.target.value); setExchangeRate(""); setAvisoCobro(""); }} className={campoCobro}>
                        <option value="1">Soles (PEN)</option><option value="2">Dólares (USD)</option>
                      </select>
                    </label>
                    {convertir && <div className="grid min-w-0 items-end gap-3 rounded-lg bg-blue-50 p-3 sm:col-span-2 sm:grid-cols-2">
                      <label className="min-w-0 font-semibold">Tipo de cambio
                        <input type="number" inputMode="decimal" min="0.000001" step="0.000001" placeholder="Ingresa la tasa" value={exchangeRate}
                          onChange={(e) => { setExchangeRate(e.target.value); setAvisoCobro(""); }} className={campoCobro} />
                      </label>
                      <p className="text-sm text-blue-900">1 {collectionCurrency === "2" ? "USD" : "PEN"} en {monedaCuenta === 2 ? "USD" : "PEN"}
                        <strong className="block">Se aplicará {aplicado > 0 ? money(aplicado, simboloCuenta) : "—"}</strong></p>
                    </div>}
                  </div>
                  <label className="block font-semibold">Referencia <span className="font-normal text-slate-500">(opcional)</span>
                    <input maxLength={120} value={referencia} placeholder="N.º de operación o transferencia" onChange={(e) => setReferencia(e.target.value)} className={campoCobro} />
                  </label>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 p-3">
                    <span className="min-w-0 flex-1 basis-44">
                      <strong className="block break-all">{archivo?.name || "Constancia de operación"}</strong>
                      <span className="text-xs text-slate-600">{archivo ? Math.ceil(archivo.size / 1024) + " KB · Se adjuntará al cobro" : "Opcional · PDF, JPG o PNG · Hasta 10 MB"}</span>
                    </span>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 font-semibold text-blue-700 focus-within:ring-2 focus-within:ring-blue-500">
                      <Paperclip size={16} />{archivo ? "Cambiar" : "Adjuntar archivo"}
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        if (file.size > 10485760 || !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
                          setAvisoCobro("Selecciona un PDF, JPG o PNG de hasta 10 MB.");
                          return;
                        }
                        setAvisoCobro("");
                        setArchivo(file);
                      }} />
                    </label>
                    {archivo && <button type="button" aria-label="Quitar constancia" className="rounded-lg p-2 text-red-700 hover:bg-red-50" onClick={() => setArchivo(null)}><Trash2 size={17} /></button>}
                  </div>
                </div>
                <div hidden={(vistaCobro === "plazo" && !!plan) || (vistaCobro === "cobro" && plan?.length === 0)} className="min-w-0 rounded-xl bg-white">
                  {vistaCobro === "plan" && !plan?.length && <p className="px-3 pt-3 text-sm text-slate-600">Crea un cronograma solo si acordaste pagos mensuales con el cliente. Guardarlo no registra un cobro.</p>}
                  <CuotasFinancieras key={collecting.id + "-" + versionPlan} tipo="cobrar" id={collecting.id}
                    saldo={Number(collecting.saldo)} editable={canWrite} alAsignar={vistaCobro === "cobro" ? setAsignaciones : undefined} alCargar={setPlan} alEditar={setEditandoPlan} />
                  {vistaCobro === "cobro" && Boolean(plan?.length) && <p className="rounded-lg bg-blue-50 p-3 text-sm font-semibold text-blue-900">Distribuido: {money(asignado, simboloCuenta)} de {money(aplicado, simboloCuenta)}</p>}
                </div>
                {vistaCobro === "plazo" && <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
                  <div><h3 className="font-bold">Ampliar el vencimiento</h3><p className="mt-1 text-slate-600">Esta acción cambia la fecha de pago y conserva el saldo pendiente.</p></div>

                  {Boolean(plan?.length) && <label className="block min-w-0 font-semibold">Cuota pendiente
                    <select className={campoCobro} value={cuotaPlazo} onChange={(e) => setCuotaPlazo(e.target.value)}>
                      <option value="">Selecciona una cuota</option>
                      {plan?.filter((c) => c.saldo > 0).map((c) => <option key={c.numero} value={c.numero}>Cuota {c.numero} · Vence {c.vencimiento.split("-").reverse().join("/")}</option>)}
                    </select>
                  </label>}
                  <label className="block min-w-0 font-semibold">Nuevo vencimiento<input type="date" className={campoCobro} value={fechaNueva} onChange={(e) => setFechaNueva(e.target.value)} /></label>
                  <label className="block font-semibold">Motivo de la ampliación<textarea rows={2} maxLength={500} placeholder="Ej. El cliente solicitó 15 días adicionales." className={campoCobro + " h-auto min-h-20 py-2"} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                </section>}
              </fieldset>
            </div>
            <footer className="max-h-[35dvh] shrink-0 space-y-2 overflow-y-auto border-t border-slate-200 bg-white px-3 py-3 sm:px-6">
              {avisoCobro && <p role="status" className="break-words rounded-lg bg-amber-50 p-2 text-amber-900">{avisoCobro}</p>}
              {vistaCobro === "cobro" && !avisoCobro && errorMonto && <p role="status" className="text-sm text-amber-800">{errorMonto}</p>}
              {vistaCobro === "plan" && editandoPlan && plan && <p className="text-xs text-slate-600">Guarda o cancela el cronograma para volver al cobro.</p>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button disabled={saving} type="button" className="rounded-lg border px-4 py-2.5 font-semibold hover:bg-slate-50" onClick={() => setCollecting(null)}>Cerrar</button>
                {vistaCobro === "cobro" && <button disabled={saving || editandoPlan || !!errorMonto || !plan} onClick={saveCollection} className="min-w-0 flex-1 rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:flex-none">
                  {saving ? "Guardando…" : "Guardar cobro"}
                </button>}
                {vistaCobro === "plan" && <button type="button" disabled={editandoPlan || saving || !plan} onClick={() => { setVistaCobro("cobro"); if (scrollCobro.current) scrollCobro.current.scrollTop = 0; }} className="rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">Volver al cobro</button>}
                {vistaCobro === "plazo" && <button type="button" disabled={saving || editandoPlan || !plan || (plan.length > 0 && !cuotaPlazo) || !fechaNueva || !motivo.trim()} onClick={ampliar}
                  className="rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">{saving ? "Guardando…" : "Guardar ampliación"}</button>}
              </div>
            </footer>
          </div>
        </dialog>
      )}
      {tracking && (
        <dialog ref={dialogoSeguimiento} aria-labelledby="titulo-seguimiento" onCancel={(e) => {
          e.preventDefault();
          if (!saving) setTracking(null);
        }} className="fixed inset-0 m-auto max-h-[94dvh] w-[95vw] max-w-2xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
          <form className="flex max-h-[94dvh] min-w-0 flex-col" onSubmit={(e) => { e.preventDefault(); void saveTracking(); }}>
            <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
              <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><ReceiptText size={23} /></span>
              <div className="min-w-0 flex-1">
                <h2 id="titulo-seguimiento" className="text-lg font-bold">Seguimiento de venta</h2>
                <p className="truncate text-slate-600">
                  <strong>{[tracking.comprobante?.serie, tracking.comprobante?.numero].filter(Boolean).join("-") || "CxC #" + tracking.id}</strong>
                  {" · "}{tracking.cliente?.nombre || tracking.comprobante?.receptor_nombre || "Cliente sin identificar"}
                </p>
              </div>
              <button type="button" aria-label="Cerrar seguimiento" disabled={saving} onClick={() => setTracking(null)}
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
            </header>
            <fieldset disabled={saving} className="min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5">
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950 sm:p-4">
                <div className="min-w-0">
                  <dt className="text-xs font-medium sm:text-sm">Saldo por cobrar</dt>
                  <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-xl">{money(tracking.saldo, tracking.moneda?.simbolo || tracking.moneda?.codigo || "S/")}</dd>
                </div>
                <div className="min-w-0 border-l border-blue-200 pl-3 sm:pl-5">
                  <dt className="text-xs font-medium sm:text-sm">Vencimiento de la factura</dt>
                  <dd className={"mt-1 text-lg font-bold tabular-nums sm:text-xl " + (tracking.estado === "vencida" ? "text-red-700" : "")}>
                    {tracking.fecha_vencimiento?.slice(0, 10).split("-").reverse().join("/") || "Sin definir"}
                  </dd>
                </div>
              </dl>
              <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <h3 className="mb-3 flex items-center gap-2 font-bold"><CalendarDays size={18} className="text-blue-700" />Seguimiento de la factura</h3>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="min-w-0 font-medium">Estado operativo
                    <select value={trackingForm.estado_operativo} className={campoCobro} onChange={(e) => setTrackingForm((f) => ({ ...f, estado_operativo: e.target.value }))}>
                      {["por_validar_factura", "registrado", "observado", "aceptado_para_pago", "vencido", "cancelado"].map((v) => <option key={v} value={v}>{labelize(v)}</option>)}
                    </select>
                  </label>
                  <label className="min-w-0 font-medium">Fecha estimada de pago
                    <input type="date" value={trackingForm.fecha_estimada_pago} onChange={(e) => setTrackingForm((f) => ({ ...f, fecha_estimada_pago: e.target.value }))} className={campoCobro} />
                  </label>
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600">Indica cuándo esperas recibir el pago. Esta fecha no cambia el vencimiento de la factura.</p>
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <h3 className="flex flex-wrap items-center gap-2 font-bold"><Landmark size={18} className="text-blue-700" />Detracción <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">Opcional</span></h3>
                <p className="mb-3 mt-1 text-xs leading-5 text-slate-600">Si corresponde, indica el importe y la fecha prevista del depósito en el Banco de la Nación.</p>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="min-w-0 font-medium">Monto programado
                    <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={trackingForm.detraccion_monto_programado} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_monto_programado: e.target.value }))} className={campoCobro} />
                  </label>
                  <label className="min-w-0 font-medium">Fecha de depósito
                    <input type="date" value={trackingForm.detraccion_fecha_programada} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_fecha_programada: e.target.value }))} className={campoCobro} />
                  </label>
                </div>
              </section>
            </fieldset>
            <footer className="max-h-[35dvh] shrink-0 space-y-2 overflow-y-auto border-t border-slate-200 bg-white px-3 py-3 sm:px-6">
              {errorSeguimiento && <p role="alert" className="break-words rounded-lg bg-red-50 p-2 text-red-800">{errorSeguimiento}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setTracking(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold hover:bg-slate-50">Cancelar</button>
                <button type="submit" disabled={saving} className="inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:flex-none">
                  {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} className="hidden sm:block" />}
                  {saving ? "Guardando…" : "Guardar seguimiento"}
                </button>
              </div>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  );
}


function DetalleVenta({ cuenta, editable, cerrar }: {
  cuenta: CuentaPorCobrar;
  editable: boolean;
  cerrar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);

  const [seccion, setSeccion] = useState("correo");
  useEffect(() => {
    const modal = dialogo.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  const documento = cuenta.comprobante;
  const numero = [documento?.serie, documento?.numero].filter(Boolean).join("-");
  const cliente = cuenta.cliente?.nombre || documento?.receptor_nombre || "Cliente sin identificar";
  const moneda = cuenta.moneda?.codigo || cuenta.moneda?.simbolo || "";
  const saldo = Number(cuenta.saldo);
  const vencida = cuenta.estado === "vencida" || (saldo > 0 && Number(cuenta.dias_retraso) > 0 && cuenta.estado !== "anulada");
  const cobrada = cuenta.estado === "cobrada";
  const fecha = (valor?: string | null) => valor ? valor.slice(0, 10).split("-").reverse().join("/") : "Sin definir";
  const opciones = [
    { id: "correo", titulo: "Correos", icono: Mail },
    { id: "cuotas", titulo: "Cuotas", icono: CalendarDays },
    { id: "cobros", titulo: "Cobros", icono: History },
  ];
  return (
    <dialog ref={dialogo} aria-labelledby="titulo-detalle-venta" onCancel={cerrar}
      className="fixed inset-0 m-auto max-h-[94dvh] w-[95vw] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[94dvh] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><ReceiptText size={24} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500">Cuenta por cobrar #{cuenta.id}</p>
            <h2 id="titulo-detalle-venta" className="break-words text-xl font-bold">{numero || "Comprobante pendiente"}</h2>
            <p className="break-words text-slate-600">{cliente}</p>
          </div>
          <button type="button" aria-label="Cerrar detalle" onClick={cerrar} className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
        </header>
        <div className="min-h-0 overflow-y-auto">
          <div className="space-y-4 px-4 py-4 sm:px-6">
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-medium text-blue-900">Saldo por cobrar</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-blue-950 sm:text-3xl">{money(saldo, moneda)}</p></div>
                <div className="text-right">
                  <span className={"inline-block rounded-full px-3 py-1 text-xs font-bold " + (vencida ? "bg-red-100 text-red-800" : cobrada ? "bg-emerald-100 text-emerald-800" : "bg-white text-blue-800")}>
                    {vencida ? "Vencida" : labelize(cuenta.estado)}
                  </span>
                  {vencida && Number(cuenta.dias_retraso) > 0 && <p className="mt-1 text-xs font-semibold text-red-700">{cuenta.dias_retraso} {Number(cuenta.dias_retraso) === 1 ? "día de retraso" : "días de retraso"}</p>}
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-blue-200 pt-3 text-blue-950">
                <div><dt className="text-xs">Total facturado</dt><dd className="font-semibold tabular-nums">{money(cuenta.total, moneda)}</dd></div>
                <div><dt className="text-xs">Importe aplicado</dt><dd className="font-semibold tabular-nums">{money(cuenta.monto_cobrado, moneda)}</dd></div>
              </dl>
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Emisión", fecha(cuenta.fecha_emision || documento?.fecha_emision)],
                ["Vencimiento", fecha(cuenta.fecha_vencimiento)],
                ["Pago estimado", fecha(cuenta.fecha_estimada_pago)],
                ["Condición de pago", documento?.condicion_pago ? labelize(documento.condicion_pago) : "Sin definir"],
              ].map(([nombre, valor]) => <div key={nombre}>
                <dt className="text-xs text-slate-500">{nombre}</dt>
                <dd className={"mt-0.5 font-semibold " + (nombre === "Vencimiento" && vencida ? "text-red-700" : "")}>{valor}</dd>
              </div>)}
            </dl>
          </div>
          <div role="group" aria-label="Secciones de la cuenta" className="sticky top-0 z-10 grid grid-cols-3 gap-1 border-b border-slate-200 bg-white px-3 sm:px-6">
            {opciones.map(({ id, titulo, icono: Icono }) => (
              <button type="button" key={id} aria-pressed={seccion === id}
                onClick={() => setSeccion(id)}
                className={"flex items-center justify-center gap-1.5 border-b-2 py-3 font-semibold " + (seccion === id ? "border-blue-700 text-blue-700" : "border-transparent text-slate-500 hover:bg-slate-50")}>
                <Icono size={16} />{titulo}
              </button>
            ))}
          </div>
          <div className="bg-slate-50 p-4 sm:px-6">
            <div hidden={seccion !== "correo"}><ConfiguracionCobranza cuenta={cuenta} editable={editable} /></div>
            <div hidden={seccion !== "cuotas"} className="rounded-xl bg-white">
              <CuotasFinancieras tipo="cobrar" id={cuenta.id} saldo={saldo} editable={editable} />
            </div>
            <div hidden={seccion !== "cobros"} className="rounded-xl border border-slate-200 bg-white p-4">
              <HistorialFinanciero movimientos={cuenta.cobros || []} tipo="cobros" editable={editable} />
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
