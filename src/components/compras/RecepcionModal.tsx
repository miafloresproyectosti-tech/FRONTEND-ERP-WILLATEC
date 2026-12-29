import { useEffect, useRef, useState } from "react";
import { Loader2, X, PackageCheck, Search, Barcode, FileText } from "lucide-react";
import { useAuth } from "../../AuthContext";
import { hasAnyExactPermission, purchaseOperationRoles } from "../../utils/permissions";
import type { Compra } from "../../services/compra.service";
import {
  confirmarRecepcionCompra, createRecepcionCompra, getRecepcionCompra,
  type RecepcionCompra,
} from "../../services/recepcionCompra.service";
import { leerSeries, pendientesCompra, validarRecepcion, type LineaRecepcion } from "./recepcion";

type Props = {
  origen: { compra: Compra } | { recepcion: RecepcionCompra };
  onClose: () => void;
  onConfirmed: () => void;
  onCancelDraft?: () => Promise<void>;
};

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const hoyLima = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima" }).format(new Date());

export default function RecepcionModal({ origen, onClose, onConfirmed, onCancelDraft }: Props) {
  const { user } = useAuth();
  const finanzas = hasAnyExactPermission(user, "contabilidad", "contabilidad.comprobantes");
  const compra = "compra" in origen ? origen.compra : null;
  const detalle = "recepcion" in origen ? origen.recepcion : null;
  const editable = purchaseOperationRoles.includes(user?.role ?? "") && (!detalle || detalle.estado === "borrador");
  const [lineas, setLineas] = useState<LineaRecepcion[]>(() => compra
    ? pendientesCompra(compra.items ?? [])
    : (detalle?.items ?? []).map((item) => ({
        ...item, pendiente: Number(item.cantidad), recibido: Number(item.compra_item?.cantidad_recibida ?? 0),
      })));
  const [cantidades, setCantidades] = useState<Record<number, number>>(() =>
    Object.fromEntries(lineas.map((item) => [item.id, item.pendiente])));
  const [textos, setTextos] = useState<Record<number, string>>({});
  const [fecha, setFecha] = useState(detalle?.fecha_recepcion?.slice(0, 10) || hoyLima());
  const [guia, setGuia] = useState(detalle?.guia_remision_numero ?? "");
  const [factura, setFactura] = useState(detalle?.factura_proveedor_numero ?? "");
  const [observacion, setObservacion] = useState(detalle?.observacion ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const borrador = useRef(detalle);
  const proveedor = compra?.proveedor?.nombre || detalle?.proveedor?.nombre || detalle?.compra?.proveedor?.nombre;
  const series = Object.fromEntries(lineas.map(({ id }) => [id, cantidades[id] > 0 ? leerSeries(textos[id] ?? "") : []]));
  const problema = validarRecepcion(lineas, cantidades, series);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  const guardar = async () => {
    if (!editable || saving) return;
    setError("");
    if (problema || !fecha) {
      setError(problema || "Selecciona la fecha de recepción.");
      return;
    }
    setSaving(true);
    try {
      const activas = lineas.filter((item) => cantidades[item.id] > 0);
      let draft = borrador.current;
      if (compra && (!draft || !actuales(draft, activas))) {
        draft = await createRecepcionCompra(compra.id, {
          fecha_recepcion: fecha,
          observacion: observacion.trim(),
          items: activas.map((item) => ({
            compra_item_id: item.id, producto_id: item.producto_id,
            descripcion: item.descripcion, cantidad: cantidades[item.id],
          })),
        });
        borrador.current = draft;
      }
      if (!draft) throw new Error("No se encontró el borrador de recepción.");
      if (!draft.items?.length) {
        draft = await getRecepcionCompra(draft.id);
        borrador.current = draft;
      }
      if (!draft.items?.length || (compra && !actuales(draft, activas))) {
        setError("El borrador no coincide con los productos seleccionados. Revisa la recepción antes de continuar.");
        return;
      }
      // Al crear el borrador un artículo externo puede quedar ligado a un producto seriado.
      if (compra) {
        const resueltas = lineas.map((linea) => {
          const item = draft.items?.find((fila) => Number(fila.compra_item_id) === linea.id);
          return item ? { ...linea, producto_id: item.producto_id, producto: item.producto ?? linea.producto } : linea;
        });
        setLineas(resueltas);
        const errorSeries = validarRecepcion(resueltas, cantidades, series);
        if (errorSeries) { setError(errorSeries); return; }
      }
      await confirmarRecepcionCompra(draft.id, {
        fecha_recepcion: fecha,
        guia_remision_numero: guia.trim() || null,
        ...(finanzas ? { factura_proveedor_numero: factura.trim() || null } : {}),
        observacion: observacion.trim() || null,
        items: draft.items.map((item) => {
          const id = compra ? Number(item.compra_item_id) : Number(item.id);
          return { recepcion_item_id: item.id, cantidad: cantidades[id], series: series[id] };
        }),
      });
      onConfirmed();
    } catch (err: any) {
      const data = err?.response?.data;
      setError(Object.values(data?.errors ?? {}).flat().join(" ") || data?.message || "No se pudo confirmar la recepción. Revisa las cantidades y las series.");
    } finally {
      setSaving(false);
    }
  };

  function actuales(draft: RecepcionCompra, activas: LineaRecepcion[]) {
    const ids = new Set(draft.items?.map((fila) => Number(fila.compra_item_id)));
    return draft.items?.length === activas.length && ids.size === activas.length && activas.every((item) => ids.has(item.id));
  }

  return (
    <dialog ref={dialog} aria-labelledby="titulo-recepcion" onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[95vw] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><PackageCheck size={24} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="titulo-recepcion" className="break-words text-lg font-bold">{compra ? "Recepcionar " + compra.numero : "Recepción " + detalle?.numero}</h2>
              {detalle && <span className={"rounded-full px-2.5 py-1 text-xs font-semibold capitalize " + (detalle.estado === "confirmada" ? "bg-emerald-50 text-emerald-800" : detalle.estado === "borrador" ? "bg-blue-50 text-blue-800" : "bg-slate-100 text-slate-700")}>{detalle.estado}</span>}
            </div>
            <p className="break-words text-sm text-slate-600">{proveedor || "Proveedor sin identificar"}{detalle?.compra?.numero && " · " + detalle.compra.numero}</p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Cerrar recepción" className="shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
        </header>
        <div className={"min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5 " + (editable ? "bg-white" : "bg-slate-50")}>
          {editable ? <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">
              <span>Usa 0 para dejar un producto pendiente.</span>
              <button type="button" disabled={saving} onClick={() => setCantidades(Object.fromEntries(lineas.map((item) => [item.id, item.pendiente])))}
                className="rounded-lg border border-blue-200 bg-white px-3 py-2 font-semibold">Recibí todo lo pendiente</button>
            </div>
            <fieldset disabled={saving} className="grid min-w-0 gap-3 text-sm font-semibold sm:grid-cols-2">
              <label>Fecha de recepción<input required type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={input} /></label>
              <label>Guía de remisión del proveedor<input maxLength={100} value={guia} onChange={(e) => setGuia(e.target.value)} placeholder="T001-000123" className={input} /></label>
              {finanzas && <label>Factura del proveedor<input maxLength={100} value={factura} onChange={(e) => setFactura(e.target.value)} placeholder="F001-000456" className={input} /></label>}
              <label>Observación<textarea rows={1} maxLength={5000} value={observacion} onChange={(e) => setObservacion(e.target.value)} className={input} /></label>
            </fieldset>
          </> : detalle && <ResumenRecepcion detalle={detalle} finanzas={finanzas} />}
          {editable && lineas.map((item) => {
            const cantidad = cantidades[item.id];
            const requeridas = item.producto?.controla_series;
            const conteo = series[item.id].length;
            const fila = detalle?.items?.find((fila) => fila.id === item.id);
            return <fieldset key={item.id} disabled={saving} className="min-w-0 rounded-xl border border-slate-200 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{item.descripcion}</p>
                  {editable && <p className="mt-1 text-xs text-slate-500">Ya recibido: {item.recibido} · Pendiente: {item.pendiente}</p>}
                  {finanzas && fila?.costo_unitario_provisional != null && <p className="text-xs text-slate-500">Costo provisional: {fila.moneda?.simbolo} {Number(fila.costo_unitario_provisional).toFixed(2)}</p>}
                </div>
                {editable ? <label className="w-28 font-semibold">Recibida
                  <input type="number" min="0" max={item.pendiente} step={requeridas || conteo ? 1 : 0.01}
                    value={Number.isFinite(cantidad) ? cantidad : ""}
                    onChange={(e) => { setCantidades({ ...cantidades, [item.id]: e.target.valueAsNumber }); setError(""); }}
                    className={input} />
                </label> : <strong>Recibido: {cantidad}</strong>}
              </div>
              {editable && cantidad > 0 && <label className="mt-3 block">
                <span className="flex flex-wrap justify-between gap-1 font-semibold">
                  Series {requeridas ? "(obligatorias)" : item.producto ? "(opcionales)" : "(según producto de destino)"}
                  <span className={conteo === cantidad ? "text-emerald-700" : "text-slate-500"}>{conteo} de {cantidad}</span>
                </span>
                <textarea rows={2} spellCheck={false} value={textos[item.id] ?? ""} placeholder={"SN001\nSN002"}
                  onChange={(e) => { setTextos({ ...textos, [item.id]: e.target.value }); setError(""); }}
                  className={input + " font-mono"} />
                <span className="block text-xs text-slate-500">Escanea o pega una serie por unidad, separada por saltos de línea, comas o punto y coma.</span>
                {!requeridas && conteo > 0 && <span className="block text-xs text-amber-800">Registrar series activará el control por serie de este producto.</span>}
              </label>}
            </fieldset>;
          })}
        </div>
        <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          {editable && <p className="mb-2 text-xs text-slate-600">Al confirmar, el stock ingresará automáticamente al Kardex.</p>}
          {error && <p role="alert" className="mb-2 max-h-24 overflow-y-auto break-words rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 text-sm font-semibold">
            {editable && onCancelDraft && <button disabled={saving} className="mr-auto rounded-lg border px-3 py-2 text-red-700" onClick={async () => {
              setSaving(true);
              try { await onCancelDraft(); } catch (err: any) { setError(err?.response?.data?.message || "No se pudo cancelar la recepción."); } finally { setSaving(false); }
            }}>Cancelar borrador</button>}
            <button disabled={saving} onClick={onClose} className={editable ? "rounded-lg border bg-white px-4 py-2" : "min-h-11 w-full rounded-lg bg-blue-700 px-6 font-semibold text-white hover:bg-blue-800 sm:w-auto"}>{editable ? "Cancelar" : "Cerrar"}</button>
            {editable && <button disabled={saving} onClick={guardar} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">
              {saving && <Loader2 size={16} className="animate-spin" />}{saving ? "Procesando…" : "Confirmar recepción"}
            </button>}
          </div>
        </footer>
      </div>
    </dialog>
  );
}

type SerieRecibida = { serie: string };
type ItemRecibido = {
  id: number;
  descripcion: string;
  cantidad: string | number;
  costo_unitario_provisional?: number | string | null;
  moneda?: { simbolo?: string; codigo?: string } | null;
  series?: SerieRecibida[];
};

function ResumenRecepcion({ detalle, finanzas }: { detalle: RecepcionCompra; finanzas: boolean }) {
  const [busqueda, setBusqueda] = useState("");
  const items: ItemRecibido[] = detalle.items || [];
  const cantidad = items.reduce((suma, item) => suma + Number(item.cantidad), 0);
  const series = items.reduce((suma, item) => suma + (item.series?.length || 0), 0);
  const filtro = busqueda.trim().toLowerCase();
  const documentos = [
    ["Guía de remisión", detalle.guia_remision_numero],
    ...(finanzas ? [["Factura del proveedor", detalle.factura_proveedor_numero]] : []),
  ];
  const formato = (valor: number) => valor.toLocaleString("es-PE", { maximumFractionDigits: 2 });
  const visibles = items.flatMap((item) => {
    const registros = item.series || [];
    const coincidencias = !filtro || item.descripcion?.toLowerCase().includes(filtro)
      ? registros : registros.filter(({ serie }) => serie.toLowerCase().includes(filtro));
    return filtro && !item.descripcion?.toLowerCase().includes(filtro) && !coincidencias.length
      ? [] : [{ item, coincidencias }];
  });

  return (
    <div className="min-w-0 space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-y-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-950 sm:grid-cols-3 sm:p-4">
        <div className="col-span-2 min-w-0 border-b border-blue-200 pb-3 sm:col-span-1 sm:border-b-0 sm:pb-0">
          <dt className="text-xs font-medium">Fecha de recepción</dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">{fechaRecepcion(detalle.fecha_recepcion)}</dd>
        </div>
        <div className="min-w-0 sm:border-l sm:border-blue-200 sm:pl-5">
          <dt className="text-xs font-medium">{detalle.estado === "confirmada" ? "Cantidad recibida" : "Cantidad registrada"}</dt>
          <dd className="mt-1 break-words text-xl font-bold tabular-nums">{formato(cantidad)}</dd>
        </div>
        <div className="min-w-0 border-l border-blue-200 pl-3 sm:pl-5">
          <dt className="text-xs font-medium">Series registradas</dt>
          <dd className="mt-1 text-xl font-bold tabular-nums">{series}</dd>
        </div>
      </dl>
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
          <h3 className="flex-1 basis-40 font-bold">Productos <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{items.length}</span></h3>
          {(series > 0 || items.length > 1) && <label className="relative min-w-0 flex-1 basis-60">
            <Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" />
            <input type="search" aria-label="Buscar producto o serie" placeholder={series ? "Buscar producto o serie" : "Buscar producto"}
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              className="h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white pl-9 pr-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm" />
          </label>}
        </div>
        {!visibles.length && <p role="status" className="border-t p-4 text-slate-600">{filtro ? "No se encontró el producto o la serie. Prueba con otro código." : "Sin productos registrados."}</p>}
        {visibles.map(({ item, coincidencias }) => (
          <article key={item.id} className="min-w-0 space-y-3 border-t border-slate-200 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 basis-40">
                <h4 className="break-words font-bold text-slate-900">{item.descripcion || "Sin descripción"}</h4>
                {finanzas && item.costo_unitario_provisional != null && <p className="mt-1 break-words text-xs text-slate-600">
                  Costo unitario provisional · <strong>{item.moneda?.simbolo || item.moneda?.codigo} {Number(item.costo_unitario_provisional).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </p>}
              </div>
              <p className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">Cantidad <strong className="ml-1 text-sm tabular-nums text-slate-950">{formato(Number(item.cantidad))}</strong></p>
            </div>
            {coincidencias.length > 0 && <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Barcode size={17} />Números de serie ({coincidencias.length}{coincidencias.length !== item.series?.length && " de " + item.series?.length})
              </p>
              <ul className="grid max-h-52 min-w-0 grid-cols-1 gap-1.5 overflow-y-auto overscroll-contain sm:grid-cols-3 md:grid-cols-4 min-[380px]:max-sm:grid-cols-2">
                {coincidencias.map(({ serie }, i) => <li key={i} className="min-w-0 select-all break-all rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-xs text-slate-800">{serie}</li>)}
              </ul>
            </div>}
          </article>
        ))}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <h3 className="mb-3 flex items-center gap-2 font-bold"><FileText size={17} className="text-blue-700" />Documentos de recepción</h3>
        <dl className={"grid gap-3 " + (finanzas ? "sm:grid-cols-2" : "")}>
          {documentos.map(([nombre, numero]) => <div key={nombre} className="min-w-0">
            <dt className="text-xs text-slate-500">{nombre}</dt>
            <dd className={"mt-1 break-words font-semibold " + (!numero ? "text-slate-500" : "")}>{numero || "Sin registrar"}</dd>
          </div>)}
        </dl>
        {detalle.observacion && <div className="mt-3 border-t border-slate-100 pt-3">
          <h4 className="text-xs font-medium text-slate-500">Observación</h4>
          <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{detalle.observacion}</p>
        </div>}
      </section>
    </div>
  );
}

function fechaRecepcion(valor?: string | null) {
  return valor ? valor.slice(0, 10).split("-").reverse().join("/") : "Sin registrar";
}
