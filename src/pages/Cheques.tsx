import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Info, X, ChevronDown, ReceiptText, Landmark, XCircle, Eye, Paperclip, CheckCircle2, FileUp, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { normalizeStorageImageUrl } from "../utils/storageImage";
import PageSizeSelect from "../components/ui/PageSizeSelect";
import { useAuth } from "../AuthContext";
import AlertasOperativasSummary from "../components/contabilidad/AlertasOperativasSummary";
import { createBanco, createCheque, deleteCheque, getBancos, getCheques, getCuentaPorPagar, getCuentasPorPagar, updateChequeStatus, uploadChequeEvidence, type Banco, type Cheque, type CuentaPorPagar } from "../services/contabilidad.service";

const initialForm = { banco_id: "", numero: "", monto: "", cuenta_por_pagar_id: "", fecha_emision: new Date().toISOString().slice(0, 10), fecha_cheque: new Date().toISOString().slice(0, 10), observacion: "" };
const label = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fechaCheque(fecha?: string | null) {
  return fecha ? fecha.slice(0, 10).split("-").reverse().join("/") : "Sin registrar";
}

function importeCheque(cheque: Cheque, monto = cheque.monto) {
  const moneda = cheque.moneda?.simbolo || cheque.moneda?.codigo || "";
  return [moneda, Number(monto).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })].filter(Boolean).join(" ");
}

function DetalleCheque({ cheque, cerrar }: { cheque: Cheque; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialogo.current?.showModal(); }, []);
  const cuentas = cheque.cuentas_por_pagar || [];
  const autor = [cheque.creado_por?.nombres, cheque.creado_por?.apellidos].filter(Boolean).join(" ");
  const fechas = [
    ["Emisión", cheque.fecha_emision],
    ["Vencimiento", cheque.fecha_cheque],
    ["Entrega", cheque.fecha_entrega],
    ["Cobro", cheque.fecha_cobro],
  ];
  return (
    <dialog ref={dialogo} aria-labelledby="detalle-cheque" onClose={cerrar}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[95vw] max-w-2xl overflow-y-auto rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
      <header className="sticky top-0 flex items-center gap-3 border-b bg-white px-5 py-4">
        <Landmark className="text-blue-700" size={23} />
        <h2 id="detalle-cheque" className="min-w-0 flex-1 break-words text-lg font-bold">Cheque N.º {cheque.numero}</h2>
        <button type="button" aria-label="Cerrar detalle" onClick={() => dialogo.current?.close()} className="rounded-lg p-2 hover:bg-slate-100"><XCircle size={21} /></button>
      </header>
      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 p-4 text-blue-950">
          <div><p className="text-xs font-medium">Importe del cheque</p><p className="text-2xl font-bold tabular-nums">{importeCheque(cheque)}</p></div>
          <span className="rounded-full border border-blue-200 bg-white px-3 py-1 font-semibold text-blue-800">{label(cheque.estado)}</span>
        </div>
        <dl className="grid grid-cols-2 gap-4">
          <div><dt className="text-slate-500">Banco</dt><dd className="font-semibold">{cheque.banco?.nombre || "Sin banco"}</dd></div>
          <div><dt className="text-slate-500">Proveedor</dt><dd className="break-words font-semibold">{cheque.proveedor?.nombre || "Sin proveedor"}</dd></div>
          {fechas.map(([nombre, valor]) => <div key={nombre}><dt className="text-slate-500">{nombre}</dt><dd className="font-semibold">{fechaCheque(valor)}</dd></div>)}
        </dl>
        <section className="overflow-hidden rounded-xl border border-slate-200">
          <h3 className="bg-slate-50 px-3 py-2.5 font-semibold">Cuentas por pagar vinculadas ({cuentas.length})</h3>
          {cuentas.length ? cuentas.map((cuenta) => {
            const documento = [cuenta.comprobante?.serie, cuenta.comprobante?.numero].filter(Boolean).join("-");
            const compra = cuenta.compra?.numero || (cuenta.pivot?.compra_id ? "Compra #" + cuenta.pivot.compra_id : "");
            return <div key={cuenta.id} className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
              <div><p className="font-semibold">{documento || "Sin comprobante"}</p>
                <p className="text-xs text-slate-600">{[compra, "CxP #" + cuenta.id].filter(Boolean).join(" · ")}</p></div>
              <div className="text-right"><p className="text-xs text-slate-500">Importe asignado</p>
                <strong>{cuenta.pivot?.monto_aplicado != null ? importeCheque(cheque, cuenta.pivot.monto_aplicado) : "Sin dato"}</strong></div>
            </div>;
          }) : <p className="p-3 text-slate-500">Sin cuentas vinculadas.</p>}
        </section>
        {cheque.observacion && <div><h3 className="font-semibold">Observación</h3><p className="whitespace-pre-wrap break-words text-slate-600">{cheque.observacion}</p></div>}
        {cheque.evidencia_path ? <a href={normalizeStorageImageUrl(cheque.evidencia_path)} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 font-semibold text-blue-700 hover:underline">
          <Paperclip size={16} className="shrink-0" /><span className="break-all">Ver evidencia · {cheque.evidencia_nombre || "Archivo adjunto"}</span>
        </a> : <p className="text-slate-500">Sin evidencia adjunta.</p>}
        {autor && <p className="border-t pt-3 text-xs text-slate-500">Registrado por {autor}</p>}
      </div>
    </dialog>
  );
}

export default function Cheques() {
  const [detalleCheque, setDetalleCheque] = useState<Cheque | null>(null);
  const { hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const canWrite = hasPermission("contabilidad.cheques");
  const canCreateBank = hasPermission("contabilidad.bancos");
  const [rows, setRows] = useState<Cheque[]>([]);
  const [banks, setBanks] = useState<Banco[]>([]);
  const [accounts, setAccounts] = useState<CuentaPorPagar[]>([]);
  const [form, setForm] = useState(initialForm);
  const [additionalAccounts, setAdditionalAccounts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [estado, setEstado] = useState("todos");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [lastPage, setLastPage] = useState(1);
  const [totalRows, setTotalRows] = useState(0);
  const [revision, setRevision] = useState(0);
  const [accountSearch, setAccountSearch] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const accountId = searchParams.get("cuenta_por_pagar_id");
    if (accountId && canWrite) {
      setForm((current) => ({ ...current, cuenta_por_pagar_id: accountId }));
      setOpen(true);
    }
  }, [searchParams, canWrite]);

  const load = () => setRevision((current) => current + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(async () => {
      try {
        const list = await getCheques({ search, estado, page, perPage });
        if (!active) return;
        const last = Math.max(1, list.last_page);
        setRows(list.data);
        setLastPage(last);
        setTotalRows(list.total);
        if (page > last) setPage(last);
      } catch {
        if (active) setError("No se pudieron cargar los cheques.");
      } finally {
        if (active) setLoading(false);
      }
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, estado, page, perPage, revision]);

  const linkedId = searchParams.get("cuenta_por_pagar_id");
  const accountId = form.cuenta_por_pagar_id;
  useEffect(() => {
    if (!open || !canWrite) return;
    let active = true;
    setCatalogLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const [catalog, ...results] = await Promise.allSettled([
          getBancos(),
          getCuentasPorPagar({ estado: "pendiente", search: accountSearch, perPage: 50 }),
          getCuentasPorPagar({ estado: "parcial", search: accountSearch, perPage: 50 }),
          getCuentasPorPagar({ estado: "vencida", search: accountSearch, perPage: 50 }),
        ] as const);
        const linked = linkedId ? await getCuentaPorPagar(linkedId).catch(() => null) : null;
        if (!active) return;
        if (catalog.status === "fulfilled") setBanks(catalog.value);
        const foundAccounts = results.flatMap((result) => result.status === "fulfilled" ? result.value.data : []);
        const failedAccounts = results.filter((result) => result.status === "rejected");
        setFormError([
          catalog.status === "rejected" ? "No se pudo cargar el catálogo de bancos." : "",
          failedAccounts.length ? "Algunas cuentas por pagar no se pudieron cargar." : "",
          linkedId && !linked ? "No se pudo consultar la cuenta vinculada." : "",
        ].filter(Boolean).join(" "));
        setAccounts((previous) => {
          const selected = previous.filter((account) => String(account.id) === accountId);
          const candidates = [...selected, ...foundAccounts, ...(linked ? [linked] : [])];
          return [...new Map(candidates.filter((account) =>
            account.proveedor?.tiene_credito && Number(account.saldo) > 0
            && ["pendiente", "parcial", "vencida"].includes(account.estado)
          ).map((account) => [account.id, account])).values()];
        });
        if (linked?.proveedor?.tiene_credito && Number(linked.saldo) > 0) {
          setForm((current) => String(linked.id) === current.cuenta_por_pagar_id
            ? { ...current, monto: current.monto || formatoMonto(Number(linked.saldo)) }
            : current);
        }
      } catch {
        if (active) setFormError("No se pudieron cargar los bancos y las cuentas por pagar.");
      } finally {
        if (active) setCatalogLoading(false);
      }
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, canWrite, accountSearch, linkedId, accountId]);

  const selectedAccount = accounts.find((account) => String(account.id) === form.cuenta_por_pagar_id);

  const registro = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open || !canWrite) return;
    const modal = registro.current;
    modal?.showModal();
    return () => modal?.close();
  }, [open, canWrite]);

  const campo = "block h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm";
  const documento = (cuenta: CuentaPorPagar) => [cuenta.comprobante?.serie, cuenta.comprobante?.numero].filter(Boolean).join("-") || cuenta.compra?.numero || "CxP #" + cuenta.id;
  const formatoMonto = (valor: number) => valor.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const importe = (cuenta: CuentaPorPagar, valor: number | string) => [cuenta.moneda?.simbolo || cuenta.moneda?.codigo, formatoMonto(Number(valor))].filter(Boolean).join(" ");
  const otrasCuentas = selectedAccount ? accounts.filter((cuenta) => cuenta.id !== selectedAccount.id &&
    cuenta.proveedor?.id === selectedAccount.proveedor?.id && cuenta.moneda?.id === selectedAccount.moneda?.id) : [];
  const total = Number(form.monto.replace(/,/g, ""));
  const extras = Object.entries(additionalAccounts).filter(([id, amount]) => id !== form.cuenta_por_pagar_id && Number(amount) > 0);
  const distribuido = extras.reduce((sum, [, amount]) => sum + Number(amount), 0);
  const principal = Math.round((total - distribuido) * 100) / 100;

  const selectAccount = (value: string) => {
    setAdditionalAccounts({});
    const account = accounts.find((item) => String(item.id) === value);
    setForm((current) => ({ ...current, cuenta_por_pagar_id: value, monto: account ? formatoMonto(Number(account.saldo)) : "" }));
  };

  const save = async () => {
    if (!form.banco_id || !form.numero.trim() || !form.monto || !selectedAccount || !form.fecha_emision || !form.fecha_cheque) { setFormError("Completa los campos obligatorios y selecciona una cuenta elegible."); return; }
    setFormError(""); setSuccess("");
    const excedeOtraCuenta = extras.some(([id, amount]) =>
      Number(amount) > Number(accounts.find((account) => String(account.id) === id)?.saldo ?? 0)
    );
    if (!Number.isFinite(total) || principal <= 0 || principal > Number(selectedAccount.saldo) || excedeOtraCuenta) {
      setFormError("Revisa los importes. Cada aplicación debe respetar el saldo de su cuenta.");
      return;
    }
    setSaving(true);
    const aplicaciones = [
      { cuenta_por_pagar_id: Number(form.cuenta_por_pagar_id), monto_aplicado: principal },
      ...extras.map(([id, amount]) => ({ cuenta_por_pagar_id: Number(id), monto_aplicado: Number(amount) })),
    ];
    try {
      await createCheque({ ...form, banco_id: Number(form.banco_id), monto: total, aplicaciones });
      setOpen(false);
      setForm(initialForm);
      setAdditionalAccounts({});
      setSuccess("Cheque registrado.");
      load();
    }
    catch (e: any) { setFormError(e?.response?.data?.message || Object.values(e?.response?.data?.errors || {}).flat()?.[0]?.toString() || "No se pudo registrar el cheque."); }
    finally { setSaving(false); }
  };

  const addBank = async () => {
    if (!canCreateBank) return;
    const nombre = window.prompt("Nombre del banco");
    if (!nombre?.trim()) return;
    try { const bank = await createBanco(nombre.trim()); setBanks((current) => [...current, bank].sort((a, b) => a.nombre.localeCompare(b.nombre))); setForm((current) => ({ ...current, banco_id: String(bank.id) })); }
    catch (e: any) { setFormError(e?.response?.data?.message || "No se pudo agregar el banco."); }
  };

  const handleRowAction = async (action: () => Promise<unknown>, message: string) => {
    setSaving(true);
    setError("");
    try {
      await action();
      setSuccess(message);
      load();
    } catch (err: any) {
      setError(err?.response?.data?.message || "No se pudo completar la operación.");
    } finally {
      setSaving(false);
    }
  };

  const mark = async (row: Cheque, next: Cheque["estado"]) => { setSaving(true); setError(""); try { await updateChequeStatus(row.id, { estado: next, fecha_entrega: next === "entregado" ? new Date().toISOString().slice(0, 10) : undefined, fecha_cobro: next === "cobrado" ? new Date().toISOString().slice(0, 10) : undefined }); load(); setSuccess(next === "cobrado" ? "Cheque cobrado. Se generó o actualizó el pago de la CxP." : next === "devuelto" || next === "anulado" ? "Cheque actualizado. El pago asociado fue revertido si correspondía." : `Cheque marcado como ${label(next)}.`); } catch (e: any) { setError(e?.response?.data?.message || "No se pudo actualizar el cheque."); } finally { setSaving(false); } };

  return <div className="min-h-screen bg-slate-50 p-3 sm:p-6"><div className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Contabilidad</p><h1 className="text-2xl font-bold text-slate-900">Cheques</h1><p className="mt-1 text-sm text-slate-500">Registra el instrumento físico sin convertirlo automáticamente en un pago.</p></div>{canWrite && <button onClick={() => { setForm(initialForm); setFormError(""); setAccountSearch(""); setAdditionalAccounts({}); setOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 font-semibold text-white"><Plus size={18} />Registrar cheque</button>}</div>
    <AlertasOperativasSummary codes={["cheques_por_cobrar", "cheques_sin_entregar"]} />
    {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
    {success && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
    <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_180px_auto]"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar número, banco o proveedor" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm" /></div><select value={estado} onChange={(e) => { setEstado(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="todos">Todos los estados</option>{["registrado", "entregado", "cobrado", "anulado", "devuelto"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select><PageSizeSelect value={perPage} onChange={(value) => { setPerPage(value); setPage(1); }} /></div>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="min-w-[920px] w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Cheque</th><th className="px-4 py-3">Proveedor</th><th className="px-4 py-3">Importe</th><th className="px-4 py-3">Vencimiento</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500"><Loader2 className="mx-auto mb-2 animate-spin" />Cargando cheques...</td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">No hay cheques que coincidan con los filtros.</td></tr> : rows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3"><button type="button" className="font-bold text-blue-700 hover:underline" onClick={() => setDetalleCheque(row)}>{row.numero}</button><div className="text-xs text-slate-500">{row.banco?.nombre || "-"}</div></td><td className="px-4 py-3">{row.proveedor?.nombre || "Sin proveedor / pendiente de factura"}</td><td className="px-4 py-3 font-semibold">{importeCheque(row)}</td><td className="px-4 py-3">{fechaCheque(row.fecha_cheque)}</td><td className="px-4 py-3"><span className="rounded-full border border-slate-200 px-2 py-1 text-xs font-semibold">{label(row.estado)}</span></td><td className="px-4 py-3"><div className="flex justify-end gap-2"><button type="button" aria-label={"Ver detalle del cheque " + row.numero} title="Ver detalle" onClick={() => setDetalleCheque(row)} className="rounded-lg bg-slate-100 p-2 text-slate-700 hover:bg-blue-100 hover:text-blue-700"><Eye size={16} /></button>{canWrite && row.estado === "registrado" && <button title="Marcar entregado" disabled={saving} onClick={() => mark(row, "entregado")} className="rounded-lg bg-amber-50 p-2 text-amber-700"><CheckCircle2 size={16} /></button>}{canWrite && row.estado === "entregado" && <button title="Marcar cobrado / pagado" disabled={saving} onClick={() => mark(row, "cobrado")} className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><CheckCircle2 size={16} /></button>}{canWrite && !["anulado", "devuelto"].includes(row.estado) && <select aria-label="Revertir estado del cheque" value="" disabled={saving} onChange={(event) => {
  const next = event.target.value as "anulado" | "devuelto";
  const message = row.estado === "cobrado" ? "Se revertirá el pago asociado. ¿Continuar?" : "¿Confirmar el cambio de estado del cheque?";
  if (next && window.confirm(message)) void mark(row, next);
}} className="rounded-lg border px-2 text-xs"><option value="">Revertir</option><option value="anulado">Anular</option><option value="devuelto">Marcar devuelto</option></select>}{canWrite && <label title="Adjuntar evidencia" className="cursor-pointer rounded-lg bg-blue-50 p-2 text-blue-700"><FileUp size={16} /><input type="file" aria-label="Adjuntar evidencia del cheque" accept=".jpg,.jpeg,.png,.pdf" disabled={saving} className="sr-only" onChange={(event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (file) void handleRowAction(() => uploadChequeEvidence(row.id, file), "Evidencia guardada.");
}} /></label>}{canWrite && row.estado !== "cobrado" && <button title="Eliminar" disabled={saving} onClick={() => {
  if (window.confirm("¿Eliminar este cheque?")) void handleRowAction(() => deleteCheque(row.id), "Cheque eliminado.");
}} className="rounded-lg bg-red-50 p-2 text-red-700"><Trash2 size={16} /></button>}</div></td></tr>)}</tbody></table></div><div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm text-slate-600"><span>Total: {totalRows}</span><div className="flex items-center gap-2"><button disabled={loading || page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button><span>{page}/{lastPage}</span><button disabled={loading || page >= lastPage} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button></div></div></div>
    {detalleCheque && <DetalleCheque cheque={detalleCheque} cerrar={() => setDetalleCheque(null)} />}
    {open && canWrite && (
      <dialog ref={registro} aria-labelledby="cheque-titulo" onCancel={(e) => { e.preventDefault(); if (!saving) setOpen(false); }}
        className="fixed inset-0 m-auto max-h-[94dvh] w-[96vw] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
        <form className="flex max-h-[94dvh] min-w-0 flex-col" onSubmit={(e) => { e.preventDefault(); if (!saving && !catalogLoading) void save(); }}>
          <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
            <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><Landmark size={23} /></span>
            <div className="min-w-0 flex-1">
              <h2 id="cheque-titulo" className="text-lg font-bold">Registrar cheque físico</h2>
              <p className="text-xs leading-5 text-slate-600 sm:text-sm">El saldo se reducirá cuando marques el cheque como <strong>cobrado</strong>.</p>
            </div>
            <button type="button" aria-label="Cerrar registro de cheque" disabled={saving} onClick={() => setOpen(false)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5">
            <fieldset disabled={saving} className="min-w-0 space-y-4">
              <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <h3 className="flex items-center gap-2 font-bold"><ReceiptText size={18} className="text-blue-700" />Cuenta por pagar</h3>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[2fr_3fr]">
                  <label className="min-w-0 font-medium">Buscar proveedor o documento
                    <span className="relative mt-1.5 block">
                      <Search size={17} className="pointer-events-none absolute left-3 top-3.5 text-slate-400" />
                      <input type="search" placeholder="Nombre o número" value={accountSearch} onChange={(e) => setAccountSearch(e.target.value)} className={campo + " pl-9"} />
                    </span>
                  </label>
                  <label className="min-w-0 font-medium">Cuenta principal
                    <select required disabled={catalogLoading} value={form.cuenta_por_pagar_id} onChange={(e) => selectAccount(e.target.value)} className={campo + " mt-1.5 truncate"}>
                      <option value="">{catalogLoading ? "Buscando cuentas…" : accounts.length ? "Selecciona una cuenta" : "Sin cuentas disponibles"}</option>
                      {accounts.map((cuenta) => <option key={cuenta.id} value={cuenta.id}>{documento(cuenta)} · {cuenta.proveedor?.nombre || "Proveedor"} · {importe(cuenta, cuenta.saldo)}</option>)}
                    </select>
                  </label>
                </div>
                {selectedAccount ? (
                  <dl className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950">
                    <div className="min-w-0 flex-1 basis-44">
                      <dt className="text-xs font-medium">Proveedor</dt>
                      <dd className="break-words font-bold">{selectedAccount.proveedor?.nombre || "Sin identificar"}</dd>
                      <dd className="mt-0.5 break-words text-xs">{documento(selectedAccount)} · Vence {fechaCheque(selectedAccount.fecha_vencimiento)}</dd>
                    </div>
                    <div className="min-w-0 sm:text-right">
                      <dt className="text-xs font-medium">Saldo de la cuenta principal</dt>
                      <dd className="break-words text-xl font-bold tabular-nums">{importe(selectedAccount, selectedAccount.saldo)}</dd>
                    </div>
                  </dl>
                ) : <p role="status" className="flex items-start gap-2 text-xs leading-5 text-slate-600">
                  {catalogLoading ? <Loader2 size={16} className="shrink-0 animate-spin" /> : <Info size={16} className="mt-0.5 shrink-0" />}
                  {catalogLoading ? "Consultando bancos y cuentas…" : "Solo se muestran cuentas con saldo pendiente de proveedores con crédito habilitado."}
                </p>}
              </section>
              <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <h3 className="flex items-center gap-2 font-bold"><Landmark size={18} className="text-blue-700" />Datos del cheque</h3>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="banco-cheque" className="font-medium">Banco</label>
                    <div className="mt-1.5 flex min-w-0 gap-2">
                      <select id="banco-cheque" required value={form.banco_id} onChange={(e) => setForm({ ...form, banco_id: e.target.value })} className={campo + " flex-1"}>
                        <option value="">Selecciona un banco</option>
                        {banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.nombre}</option>)}
                      </select>
                      {canCreateBank && <button type="button" onClick={addBank} className="rounded-lg border border-blue-200 bg-blue-50 px-3 text-blue-700 hover:bg-blue-100" title="Agregar banco" aria-label="Agregar banco"><Plus size={17} /></button>}
                    </div>
                  </div>
                  <label className="min-w-0 font-medium">Número de cheque
                    <input required placeholder="Ej. 0012564" value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} className={campo + " mt-1.5"} />
                  </label>
                  <label className="min-w-0 font-medium">Fecha de emisión
                    <input required type="date" value={form.fecha_emision} onChange={(e) => setForm({ ...form, fecha_emision: e.target.value })} className={campo + " mt-1.5"} />
                  </label>
                  <label className="min-w-0 font-medium">Fecha de vencimiento del cheque
                    <input required type="date" value={form.fecha_cheque} onChange={(e) => setForm({ ...form, fecha_cheque: e.target.value })} className={campo + " mt-1.5"} />
                  </label>
                </div>
                <label className="block min-w-0 font-medium">Monto del cheque
                  <span className="relative mt-1.5 block">
                    <span className="absolute left-3 top-3 font-semibold text-slate-500">{selectedAccount?.moneda?.simbolo || selectedAccount?.moneda?.codigo}</span>
                    <input required type="text" inputMode="decimal" placeholder="0.00" value={form.monto}
                      onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/[^\d.]/g, "") })}
                      onBlur={() => {
                        const valor = Number(form.monto.replace(/,/g, ""));
                        if (form.monto && Number.isFinite(valor)) setForm((actual) => ({ ...actual, monto: formatoMonto(valor) }));
                      }} className={campo + " pl-14 text-right font-semibold tabular-nums"} />
                  </span>
                  <span className="mt-1 block text-xs font-normal text-slate-500">Se completa con el saldo de la cuenta. Puedes ajustarlo para un pago parcial.</span>
                </label>
                {selectedAccount && otrasCuentas.length > 0 && <details className="group rounded-lg border border-slate-200">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 font-semibold text-blue-800">
                    Distribuir entre otras facturas <ChevronDown size={17} className="shrink-0 group-open:rotate-180" />
                  </summary>
                  <div className="space-y-3 px-3 pb-3">
                    <p className="text-xs leading-5 text-slate-600">Indica cuánto corresponde a cada factura del mismo proveedor y moneda. El resto se aplica a la cuenta principal.</p>
                    {otrasCuentas.map((cuenta) => (
                      <label key={cuenta.id} className="grid min-w-0 grid-cols-1 items-center gap-2 border-t pt-2 sm:grid-cols-[1fr_150px]">
                        <span className="min-w-0 break-words font-semibold">{documento(cuenta)}<span className="block text-xs font-normal text-slate-600">Saldo: {importe(cuenta, cuenta.saldo)}</span></span>
                        <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" max={Number(cuenta.saldo)}
                          value={additionalAccounts[cuenta.id] || ""} onChange={(e) => setAdditionalAccounts((actual) => ({ ...actual, [cuenta.id]: e.target.value }))} className={campo + " text-right"} />
                      </label>
                    ))}
                  </div>
                </details>}
                {selectedAccount && distribuido > 0 && <div className="space-y-1 rounded-lg bg-blue-50 p-3 text-blue-950">
                  <p className="flex flex-wrap justify-between gap-1">Otras facturas <strong>{importe(selectedAccount, distribuido)}</strong></p>
                  <p className="flex flex-wrap justify-between gap-1">Cuenta principal <strong>{importe(selectedAccount, principal)}</strong></p>
                </div>}
                <label className="block font-medium">Observación <span className="font-normal text-slate-500">(opcional)</span>
                  <textarea value={form.observacion} placeholder="Ej. Entregar el cheque al proveedor el viernes" onChange={(e) => setForm({ ...form, observacion: e.target.value })} className="mt-1.5 block min-h-16 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-base font-normal focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm" rows={2} />
                </label>
              </section>
            </fieldset>
          </div>
          <footer className="max-h-[35dvh] shrink-0 space-y-2 overflow-y-auto border-t border-slate-200 bg-white p-3 sm:px-5">
            {formError && <p role="alert" className="break-words rounded-lg bg-red-50 p-2 text-red-800">{formError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setOpen(false)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold hover:bg-slate-50">Cancelar</button>
              <button type="submit" disabled={saving || catalogLoading} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:flex-none">
                {saving && <Loader2 className="animate-spin" size={16} />}{saving ? "Guardando…" : "Guardar cheque"}
              </button>
            </div>
          </footer>
        </form>
      </dialog>
    )}
  </div></div>;
}
