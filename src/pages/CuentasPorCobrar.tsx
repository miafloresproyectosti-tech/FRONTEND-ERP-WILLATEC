import HistorialFinanciero from "../components/contabilidad/HistorialFinanciero";
import CuotasFinancieras, { type AsignacionCuota } from "../components/contabilidad/CuotasFinancieras";
import EstimacionSunat from "../components/contabilidad/EstimacionSunat";
import ConfiguracionCobranza from "../components/contabilidad/ConfiguracionCobranza";
import { useEffect, useRef, useState } from "react";
import { Eye, HandCoins, Loader2, Pencil, Search, XCircle } from "lucide-react";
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
      setAvisoCobro("Se amplió el plazo. El saldo sigue pendiente de cobro.");
      await fetchRows();
    } catch (err: any) {
      setAvisoCobro(err.response?.data?.message || "No se pudo ampliar el plazo.");
    } finally {
      setSaving(false);
    }
  }

  const saveCollection = async () => {
    if (!collecting || saving || editandoPlan) return;
    const amount = Number(monto);
    const balance = Number(collecting.saldo);
    if (!Number.isFinite(amount) || amount <= 0 || amount > balance) {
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
    if (!tracking) return; setSaving(true); setError("");
    try { await actualizarSeguimientoCuentaPorCobrar(tracking.id, trackingForm); setTracking(null); await fetchRows(); }
    catch (err: any) { setError(err?.response?.data?.message || "No se pudo actualizar el seguimiento."); }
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
            <tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500"><Loader2 className="mx-auto mb-2 animate-spin" />Cargando...</td></tr> : rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No hay cuentas que coincidan con los filtros.</td></tr> : rows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{row.comprobante?.serie}-{row.comprobante?.numero}</td><td className="px-4 py-3">{row.cliente?.nombre || row.comprobante?.receptor_nombre || "-"}</td><td className="px-4 py-3">{row.oc_recibida?.numero || "-"}</td><td className="px-4 py-3">{money(row.total, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3">{money(row.monto_cobrado, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3 font-semibold">{money(row.saldo, row.moneda?.simbolo || "S/")}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{labelize(row.estado)}</span><span className="mt-1 block text-[11px] text-slate-500">{row.fecha_vencimiento ? `Vence ${row.fecha_vencimiento}` : "Vencimiento pendiente"} · {labelize(row.estado_operativo)} · {row.dias_retraso || 0} días</span></td><td className="sticky right-0 bg-white px-4 py-3"><div className="flex justify-end gap-2"><button aria-label="Ver detalle" title="Ver detalle" onClick={async () => { setError(""); try { setDetail(await getCuentaPorCobrar(row.id)); } catch (err: any) { setError(err?.response?.data?.message || "No se pudo cargar el detalle."); } }} className="rounded-lg bg-slate-100 p-2"><Eye size={16} /></button>{canWrite && <button title="Seguimiento" onClick={() => { setTracking(row); setTrackingForm({ estado_operativo: row.estado_operativo || "por_validar_factura", fecha_estimada_pago: row.fecha_estimada_pago || "", detraccion_monto_programado: String(row.detraccion_monto_programado || ""), detraccion_fecha_programada: row.detraccion_fecha_programada || "" }); }} className="rounded-lg bg-blue-50 p-2 text-blue-700"><Pencil size={16} /></button>}{canWrite && !["cobrada", "anulada"].includes(row.estado) && <button aria-label="Registrar cobro" title="Registrar cobro" onClick={() => { setAvisoCobro(""); setArchivo(null); setPlan(null); setCuotaPlazo(""); setFechaNueva(""); setMotivo(""); setAsignaciones([]); setCollecting(row); setMonto(String(row.saldo || "")); setReferencia(""); setCollectionCurrency(String(row.moneda?.id || 1)); setExchangeRate("1"); setIdempotencyKey(`cobro-ui-${row.id}-${crypto.randomUUID()}`); }} className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><HandCoins size={16} /></button>}</div></td></tr>)}</tbody>
          </table></div><div className="flex items-center justify-between border-t px-4 py-3 text-sm text-slate-500"><span>Total: {total}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button><span className="px-2 py-1">{page}/{lastPage}</span><button disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button></div></div>
        </div>
      </div>
      {(collecting || detail) && <Modal title={collecting ? "Registrar cobro" : `Detalle CxC #${detail?.id}`} onClose={() => { if (saving) return; setCollecting(null); setDetail(null); }}>{collecting ? <div className="space-y-3"><div className="rounded-xl bg-slate-50 p-3 text-sm"><span className="text-slate-500">Saldo disponible</span><p className="text-lg font-bold text-slate-900">{money(collecting.saldo, collecting.moneda?.simbolo || "S/")}</p></div><label className="block text-sm font-medium">Monto<input type="number" min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm" /></label><div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">Moneda<select value={collectionCurrency} onChange={(e) => setCollectionCurrency(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2"><option value="1">PEN</option><option value="2">USD</option></select></label>{Number(collectionCurrency) !== Number(collecting.moneda?.id) && <label className="text-sm font-medium">Tipo de cambio<input type="number" min="0.000001" step="0.000001" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" /></label>}</div><label className="block text-sm font-medium">Referencia<input value={referencia} onChange={(e) => setReferencia(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm" /></label><label className="block rounded-xl border border-dashed border-blue-300 bg-blue-50/60 p-3 text-sm font-semibold text-blue-950">
              Constancia de operación <span className="font-normal">(opcional)</span>
              <input type="file" disabled={saving} accept=".pdf,.jpg,.jpeg,.png" className="mt-2 block w-full text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-blue-700 file:px-3 file:py-2 file:text-white"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setAvisoCobro("");
                  if (file && (file.size > 10485760 || !/\.(pdf|jpe?g|png)$/i.test(file.name))) {
                    e.target.value = "";
                    setArchivo(null);
                    setAvisoCobro("Selecciona un PDF, JPG o PNG de hasta 10 MB.");
                  } else setArchivo(file ?? null);
                }} />
              <span className="mt-1 block text-xs font-normal text-slate-600">PDF, JPG o PNG · Máximo 10 MB</span>
            </label>
            <CuotasFinancieras key={collecting.id + "-" + versionPlan} tipo="cobrar" id={collecting.id}
              saldo={Number(collecting.saldo)} editable={canWrite} alAsignar={setAsignaciones} alCargar={setPlan} alEditar={setEditandoPlan} />
            <details className="rounded-xl border border-slate-200 p-3 text-sm">
              <summary className="cursor-pointer font-semibold text-blue-800">Ampliar plazo de cobro</summary>
              <div className="mt-3 space-y-3">
                {plan?.length ? <label className="block">Cuota pendiente
                  <select className="mt-1 w-full rounded-lg border p-2" value={cuotaPlazo} onChange={(e) => setCuotaPlazo(e.target.value)}>
                    <option value="">Selecciona una cuota</option>
                    {plan.filter((c) => c.saldo > 0).map((c) => <option key={c.numero} value={c.numero}>Cuota {c.numero} · Vence {c.vencimiento}</option>)}
                  </select>
                </label> : <p>Vencimiento actual: {collecting.fecha_vencimiento?.slice(0,10) || "Sin definir"}</p>}
                <label className="block">Nuevo vencimiento<input type="date" className="mt-1 w-full rounded-lg border p-2" value={fechaNueva} onChange={(e) => setFechaNueva(e.target.value)} /></label>
                <label className="block">Motivo de la ampliación<textarea rows={2} maxLength={500} className="mt-1 w-full rounded-lg border p-2" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                <button type="button" disabled={saving || editandoPlan || !plan || (plan.length > 0 && !cuotaPlazo) || !fechaNueva || !motivo.trim()} onClick={ampliar}
                  className="w-full rounded-lg bg-indigo-700 p-2 font-semibold text-white disabled:opacity-50">Guardar ampliación sin registrar cobro</button>
              </div>
            </details>
            {avisoCobro && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{avisoCobro}</p>}
<button disabled={saving || editandoPlan || !monto || !plan} onClick={saveCollection} className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Guardando..." : "Guardar cobro"}</button></div> : <div className="space-y-2">{detail && <dl className="grid grid-cols-2 gap-2 rounded-xl border p-3 text-sm"><div><dt>Comprobante</dt><dd>{detail.comprobante ? `${detail.comprobante.serie}-${detail.comprobante.numero}` : "Pendiente"}</dd></div><div><dt>Emisión</dt><dd>{detail.fecha_emision || detail.comprobante?.fecha_emision || "Pendiente"}</dd></div><div><dt>Vencimiento</dt><dd>{detail.fecha_vencimiento || "Pendiente de definir"}</dd></div><div><dt>Moneda y total</dt><dd>{detail.moneda?.codigo} {detail.total}</dd></div><div><dt>Importe aplicado</dt><dd>{detail.monto_cobrado}</dd></div><div><dt>Saldo</dt><dd>{detail.saldo}</dd></div><div><dt>Estado financiero</dt><dd>{detail.estado}</dd></div><div><dt>Condición</dt><dd>{detail.comprobante?.condicion_pago || "Pendiente"}</dd></div></dl>}{detail && <ConfiguracionCobranza key={detail.id} cuenta={detail} editable={canWrite} />}{detail && <CuotasFinancieras key={detail.id} tipo="cobrar" id={detail.id} saldo={Number(detail.saldo)} editable={canWrite} />}<HistorialFinanciero key={detail?.id} movimientos={detail?.cobros || []} tipo="cobros" editable={canWrite} /></div>}</Modal>}
      {tracking && <Modal title="Seguimiento de venta" onClose={() => setTracking(null)}><div className="space-y-3"><label className="block text-sm font-medium">Estado operativo<select value={trackingForm.estado_operativo} onChange={(e) => setTrackingForm((f) => ({ ...f, estado_operativo: e.target.value }))} className="mt-1 w-full rounded-xl border px-3 py-2">{["por_validar_factura", "registrado", "observado", "aceptado_para_pago", "vencido", "cancelado"].map((v) => <option key={v} value={v}>{labelize(v)}</option>)}</select></label><label className="block text-sm font-medium">Fecha estimada de pago<input type="date" value={trackingForm.fecha_estimada_pago} onChange={(e) => setTrackingForm((f) => ({ ...f, fecha_estimada_pago: e.target.value }))} className="mt-1 w-full rounded-xl border px-3 py-2" /></label><div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">Detracción programada<input type="number" min="0" step="0.01" value={trackingForm.detraccion_monto_programado} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_monto_programado: e.target.value }))} className="mt-1 w-full rounded-xl border px-3 py-2" /></label><label className="text-sm font-medium">Fecha detracción<input type="date" value={trackingForm.detraccion_fecha_programada} onChange={(e) => setTrackingForm((f) => ({ ...f, detraccion_fecha_programada: e.target.value }))} className="mt-1 w-full rounded-xl border px-3 py-2" /></label></div><button onClick={saveTracking} disabled={saving} className="w-full rounded-xl bg-blue-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">Guardar seguimiento</button></div></Modal>}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button onClick={onClose}><XCircle /></button></div>{children}</div></div>;
}
