import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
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
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 id="titulo-recepcion" className="text-lg font-bold">{compra ? "Recepcionar " + compra.numero : "Recepción " + detalle?.numero}</h2>
            <p className="text-sm text-slate-500">{proveedor || "Proveedor"}{detalle && " · " + detalle.estado}</p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Cerrar recepción" className="rounded-lg p-2 hover:bg-slate-100"><X size={19} /></button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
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
          </> : <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p>Fecha de recepción: {fecha}</p><p>Guía: {guia || "Sin registrar"}</p>
            {finanzas && <p>Factura: {factura || "Sin registrar"}</p>}
            {observacion && <p className="break-words">Observación: {observacion}</p>}
          </div>}
          {lineas.map((item) => {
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
              {!editable && fila?.series?.length > 0 && <p className="mt-2 break-words text-slate-700">Series: {fila.series.map((registro: { serie: string }) => registro.serie).join(", ")}</p>}
            </fieldset>;
          })}
        </div>
        <footer className="border-t bg-slate-50 px-5 py-3">
          {editable && <p className="mb-2 text-xs text-slate-600">Al confirmar, el stock ingresará automáticamente al Kardex.</p>}
          {error && <p role="alert" className="mb-2 max-h-24 overflow-y-auto break-words rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 text-sm font-semibold">
            {editable && onCancelDraft && <button disabled={saving} className="mr-auto rounded-lg border px-3 py-2 text-red-700" onClick={async () => {
              setSaving(true);
              try { await onCancelDraft(); } catch (err: any) { setError(err?.response?.data?.message || "No se pudo cancelar la recepción."); } finally { setSaving(false); }
            }}>Cancelar borrador</button>}
            <button disabled={saving} onClick={onClose} className="rounded-lg border bg-white px-4 py-2">{editable ? "Cancelar" : "Cerrar"}</button>
            {editable && <button disabled={saving} onClick={guardar} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">
              {saving && <Loader2 size={16} className="animate-spin" />}{saving ? "Procesando…" : "Confirmar recepción"}
            </button>}
          </div>
        </footer>
      </div>
    </dialog>
  );
}
