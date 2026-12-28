import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, PackageCheck, XCircle } from "lucide-react";
import { useAuth } from "../../AuthContext";
import { descargarEvidenciaOcAtencion } from "../../services/ordenCompra.service";
import { cancelarOcAtencion, confirmarOcAtencion, createOcAtencion, getOcRecibidaAtenciones, type OcAtencion, type OcRecibida, type OcRecibidaItem } from "../../services/ordenCompra.service";

const today = new Date().toISOString().slice(0, 10);
const message = (error: any) => error?.response?.data?.message || Object.values(error?.response?.data?.errors || {}).flat()?.[0]?.toString() || "No se pudo completar la acción.";

export default function OcAtencionesPanel({ oc, onChanged }: { oc: OcRecibida; onChanged: () => Promise<OcRecibida> }) {
  const { user } = useAuth();
  const canWrite = ["SUPERADMIN", "ADMIN", "LOGISTICA"].includes(user?.role || "");
  const [rows, setRows] = useState<OcAtencion[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [series, setSeries] = useState<Record<number, number[]>>({});
  const [observation, setObservation] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [entrega, setEntrega] = useState<OcAtencion | null>(null);

  const load = async () => { setLoading(true); setError(""); try { setRows(await getOcRecibidaAtenciones(oc.id)); } catch (err) { setError(message(err)); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, [oc.id]);
  const pending = useMemo(() => { const used = new Map<number, number>(); rows.filter((row) => row.estado !== "cancelado").forEach((row) => row.items?.forEach((item) => used.set(Number(item.oc_recibida_item_id), (used.get(Number(item.oc_recibida_item_id)) || 0) + Number(item.cantidad || 0)))); return Object.fromEntries((oc.items || []).filter((item) => item.seleccionado !== false).map((item) => [item.id, Math.max(Number(item.cantidad_recibida || 0) - (used.get(item.id) || 0), 0)])); }, [oc.items, rows]);
  const limite = (item: OcRecibidaItem) => Math.min(
    pending[item.id] ?? 0,
    Number(item.cantidad_preparable ?? (item.comprado ? pending[item.id] : 0)),
  );

  const seriesElegibles = (item: OcRecibidaItem) => {
    const ocupadas = new Set(rows.filter((row) => row.estado !== "cancelado")
      .flatMap((row) => row.items?.flatMap((linea) => linea.series?.map((serie) => Number(serie.id)) ?? []) ?? []));
    return (item.cotizacion_item?.producto?.series ?? []).filter((serie) =>
      !ocupadas.has(Number(serie.id)) && (serie.estado === "disponible" ||
        (serie.estado === "reservado" && Number(serie.oc_recibida_id) === oc.id &&
          Number(serie.cotizacion_item_id) === Number(item.cotizacion_item_id))));
  };

  const start = async () => {
    setError("");
    setActionId(-2);
    try {
      const actual = await onChanged();
      await load();
      setQuantities(Object.fromEntries((actual.items ?? []).filter((item) => item.seleccionado !== false).map((item) => {
        const faltan = Number(item.cantidad_pendiente_preparacion ?? pending[item.id] ?? 0);
        const disponible = Number(item.cantidad_preparable ?? (item.comprado ? faltan : 0));
        return [item.id, disponible >= faltan ? faltan : 0];
      })));
      setSeries({});
      setObservation("");
      setCreating(true);
    } catch (err) {
      setError(message(err));
    } finally {
      setActionId(null);
    }
  };

  const changeQuantity = (itemId: number, cantidad: number) => {
    setError("");
    setQuantities((actual) => ({ ...actual, [itemId]: cantidad }));
    setSeries((actual) => ({ ...actual, [itemId]: (actual[itemId] ?? []).slice(0, Math.max(0, Math.floor(cantidad))) }));
  };

  const toggleSerie = (itemId: number, serieId: number) => {
    setError("");
    setSeries((prev) => {
      const seleccionadas = prev[itemId] ?? [];
      return {
        ...prev,
        [itemId]: seleccionadas.includes(serieId)
          ? seleccionadas.filter((id) => id !== serieId)
          : [...seleccionadas, serieId],
      };
    });
  };

  const save = async () => {
    const items = (oc.items ?? []).filter((item) => item.seleccionado !== false).map((item) => ({
      oc_recibida_item_id: item.id,
      cantidad: Number(quantities[item.id] || 0),
      producto_serie_ids: series[item.id] || [],
    })).filter((item) => item.cantidad > 0);
    if (!items.length) return setError("Ingresa al menos una cantidad disponible.");
    const usadas = new Set<number>();
    for (const linea of oc.items ?? []) {
      if (linea.seleccionado === false) continue;
      const cantidad = quantities[linea.id] || 0;
      if (!cantidad) continue;
      if (cantidad < 0 || cantidad > limite(linea)) return setError(linea.descripcion + ": la cantidad supera el stock que puedes preparar.");
      const ids = series[linea.id] ?? [];
      if ((linea.cotizacion_item?.producto?.controla_series || seriesElegibles(linea).length > 0) && ids.length !== cantidad) {
        return setError(linea.descripcion + ": selecciona una serie por cada unidad a preparar.");
      }
      for (const id of ids) {
        if (usadas.has(id)) return setError("Una misma serie no puede estar en dos líneas.");
        usadas.add(id);
      }
    }
    setActionId(-1);
    setError("");
    try {
      await createOcAtencion(oc.id, { fecha_atencion: today, tipo_atencion: "entrega_cliente", observacion: observation, items });
      setCreating(false);
      await load();
      await onChanged();
    } catch (err) {
      setError(message(err));
    } finally {
      setActionId(null);
    }
  };

  async function act(row: OcAtencion, action: "confirm" | "cancel") {
    if (action === "confirm") {
      setError("");
      setEntrega(row);
      return;
    }
    if (!window.confirm("¿Cancelar atención?")) return;
    setActionId(row.id);
    try { await cancelarOcAtencion(row.id); await load(); await onChanged(); }
    catch (err) { setError(message(err)); }
    finally { setActionId(null); }
  }

  async function confirmarEntrega(formulario: HTMLFormElement) {
    if (!entrega) return;
    setActionId(entrega.id);
    setError("");
    try {
      await confirmarOcAtencion(entrega.id, new FormData(formulario));
      setEntrega(null);
      await load();
      await onChanged();
    } catch (err) { setError(message(err)); }
    finally { setActionId(null); }
  }

  return <section className="rounded-xl border border-gray-200 dark:border-slate-800"><div className="flex items-center justify-between border-b p-4"><div><h3 className="font-semibold">Atenciones y entregas</h3><p className="text-xs text-slate-500">La entrega se marca únicamente al confirmar una atención y su salida de Kardex.</p></div>{canWrite && !creating && <button onClick={() => void start()} disabled={loading || actionId !== null || !Object.values(pending).some((value) => value > 0)} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{actionId === -2 ? <Loader2 className="animate-spin" size={16}/> : <PackageCheck size={16}/>}Preparar</button>}</div><div className="space-y-3 p-4">
    {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {oc.disponibilidad_referencial != null && !["atendido", "cancelado"].includes(oc.estado || "") && (
      <p className="rounded-lg border p-2 text-sm">
        {oc.disponibilidad_referencial ? "Stock suficiente para la orden. Se volverá a comprobar al preparar." : "Falta stock para completar la orden. Puedes preparar las líneas con unidades disponibles."}
      </p>
    )}
    {loading ? <div className="p-6 text-center text-slate-500"><Loader2 className="mx-auto animate-spin"/>Cargando...</div> : creating ? <div className="space-y-3">{(oc.items ?? []).filter((item) => item.seleccionado !== false).map((item) => {
      const disponible = limite(item);
      const faltan = pending[item.id] ?? 0;
      const cantidad = quantities[item.id] || 0;
      const elegibles = seriesElegibles(item);
      const seleccionadas = series[item.id] ?? [];
      const completa = disponible >= faltan;
      const sinVinculo = !item.producto_inventario_id && !item.cotizacion_item?.producto_id;
      const ocupadas = new Set(Object.entries(series).filter(([id]) => Number(id) !== item.id).flatMap(([, ids]) => ids));
      const paraSeleccionar = elegibles.filter((serie) => !ocupadas.has(serie.id)).slice(0, cantidad);
      return <div key={item.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{item.descripcion}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Pendiente {faltan} · Se pueden preparar {disponible}
              {Number(item.cantidad_reservada_propia) > 0 && " · Reserva propia " + item.cantidad_reservada_propia}
            </p>
            <p className={"mt-1 text-xs font-semibold " + (completa ? "text-emerald-700" : "text-amber-700")}>
              {item.entregado ? "Entregado" : !faltan ? "En preparación" : sinVinculo ? "Sin producto interno vinculado" :
                completa ? "Stock cubierto" : disponible > 0 ? "Stock parcial · faltan " + Number((faltan - disponible).toFixed(2)) : "Sin stock disponible para esta línea"}
            </p>
          </div>
          <label className="text-xs font-semibold">A preparar
            <input type="number" min={0} max={disponible} step={item.cotizacion_item?.producto?.controla_series || elegibles.length ? 1 : 0.01}
              disabled={disponible <= 0 || actionId !== null} value={cantidad}
              onChange={(e) => changeQuantity(item.id, Number(e.target.value))}
              className="mt-1 block w-24 rounded-lg border px-2 py-2 text-right text-sm disabled:bg-slate-100 disabled:text-slate-400 dark:bg-slate-900"/>
          </label>
        </div>
        {disponible > 0 && elegibles.length > 0 && <div className="mt-3 rounded-lg bg-blue-50 p-3 text-blue-950 dark:bg-slate-800 dark:text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span>Series seleccionadas: {seleccionadas.length} de {cantidad}</span>
            <button type="button" disabled={actionId !== null || !cantidad} className="rounded-lg border bg-white px-2 py-1 text-blue-700 disabled:opacity-40"
              onClick={() => setSeries((prev) => ({ ...prev, [item.id]: seleccionadas.length === cantidad ? [] : paraSeleccionar.map((serie) => serie.id) }))}>
              {seleccionadas.length === cantidad && cantidad > 0 ? "Limpiar selección" : "Seleccionar " + paraSeleccionar.length + " series"}
            </button>
          </div>
          <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {elegibles.map((serie) => {
              const activa = seleccionadas.includes(serie.id);
              return <button key={serie.id} type="button" aria-pressed={activa}
                disabled={actionId !== null || ocupadas.has(serie.id) || (!activa && seleccionadas.length >= cantidad)}
                onClick={() => toggleSerie(item.id, serie.id)}
                className={"break-all rounded-md border px-2 py-1 text-xs disabled:opacity-50 " + (activa ? "bg-blue-700 text-white" : "bg-white text-slate-800")}>
                {serie.serie}
              </button>;
            })}
          </div>
        </div>}
      </div>;
    })}
<textarea value={observation} onChange={(e) => setObservation(e.target.value)} rows={2} placeholder="Observación de preparación" className="w-full rounded-lg border p-2"/><div className="flex justify-end gap-2"><button onClick={() => setCreating(false)} className="rounded-lg border px-3 py-2">Cancelar</button><button disabled={actionId !== null} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white">{actionId === -1 && <Loader2 size={16} className="animate-spin"/>}Guardar preparación</button></div></div> : rows.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">Aún no existen atenciones.</p> : rows.map((row) => <article key={row.id} className="rounded-lg bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{row.numero}</strong><p className="text-xs text-slate-500">{row.estado} · {row.fecha_atencion}</p>{row.receptor_entrega && <p className="text-xs">{row.receptor_entrega} · {row.lugar_entrega} · {row.fecha_entrega}</p>}{row.evidencia_entrega_path && <button className="text-xs text-blue-700" onClick={() => void descargarEvidenciaOcAtencion(row.id).catch((err) => setError(message(err)))}>Descargar evidencia</button>}</div>{canWrite && row.estado === "preparando" && <div className="flex gap-2"><button disabled={actionId !== null} onClick={() => void act(row, "cancel")} className="rounded-lg bg-red-50 p-2 text-red-700"><XCircle size={16}/></button><button disabled={actionId !== null} onClick={() => void act(row, "confirm")} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">{actionId === row.id ? <Loader2 size={16} className="animate-spin"/> : <CheckCircle2 size={16}/>}Confirmar entrega</button></div>}</div></article>)}
    {entrega && <div role="dialog" aria-modal="true" aria-label="Confirmar entrega" className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <form className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 dark:bg-slate-900" onSubmit={(e) => { e.preventDefault(); void confirmarEntrega(e.currentTarget); }}>
        <h3 className="font-semibold">Confirmar entrega {entrega.numero}</h3>
        <label className="block">Receptor<input className="block w-full rounded border p-2" name="receptor_entrega" required maxLength={255} /></label>
        <label className="block">Lugar de entrega<input className="block w-full rounded border p-2" name="lugar_entrega" required maxLength={255} /></label>
        <label className="block">Fecha y hora en Lima<input className="block w-full rounded border p-2" name="fecha_entrega" type="datetime-local" required /></label>
        <label className="block">Evidencia<input className="block" name="evidencia_entrega" type="file" accept=".pdf,.jpg,.jpeg,.png" required /></label>
        <label className="block">Observaciones<textarea className="block w-full rounded border p-2" name="observacion" /></label>
        {error && <p role="alert">{error}</p>}
        <div className="flex gap-4"><button type="button" disabled={actionId !== null} onClick={() => setEntrega(null)}>Cerrar</button><button disabled={actionId !== null}>{actionId !== null ? "Confirmando…" : "Confirmar y registrar salida"}</button></div>
      </form>
    </div>}
  </div></section>;
}
