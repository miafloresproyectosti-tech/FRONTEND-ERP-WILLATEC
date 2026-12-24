import type { CompraItem } from "../../services/compra.service";

export type LineaRecepcion = Pick<CompraItem, "id" | "descripcion" | "producto_id" | "producto"> & {
  pendiente: number;
  recibido: number;
};

export function pendientesCompra(items: CompraItem[]) {
  return items.map((item) => ({
    ...item,
    recibido: Number(item.cantidad_recibida ?? 0),
    pendiente: Math.round((Number(item.cantidad) - Number(item.cantidad_recibida ?? 0)) * 100) / 100,
  })).filter((item) => item.estado !== "cancelado" && item.pendiente > 0);
}

export const leerSeries = (texto: string) =>
  texto.split(/[\r\n,;]+/).map((serie) => serie.trim()).filter(Boolean);

export function validarRecepcion(
  items: LineaRecepcion[],
  cantidades: Record<number, number>,
  series: Record<number, string[]>,
) {
  const registradas = new Map<number, Set<string>>();
  let hayUnidades = false;
  for (const item of items) {
    const cantidad = cantidades[item.id];
    const numeros = series[item.id] ?? [];
    if (!Number.isFinite(cantidad) || cantidad < 0 || cantidad > item.pendiente ||
        Math.abs(cantidad * 100 - Math.round(cantidad * 100)) > 0.000001) {
      return `${item.descripcion}: indica una cantidad entre 0 y ${item.pendiente}, con hasta dos decimales.`;
    }
    if (!cantidad) continue;
    hayUnidades = true;
    if (!item.producto?.controla_series && !numeros.length) continue;
    if (!Number.isInteger(cantidad)) return `${item.descripcion}: las unidades con serie deben ser enteras.`;
    if (numeros.length !== cantidad) return `${item.descripcion}: ingresaste ${numeros.length} de ${cantidad} series. Registra una por unidad.`;
    const producto = item.producto_id ?? item.producto?.id;
    const vistas = producto ? registradas.get(producto) ?? new Set<string>() : new Set<string>();
    for (const serie of numeros) {
      if (serie.length > 255 || serie === "0") return `${item.descripcion}: revisa el número de serie «${serie}».`;
      if (vistas.has(serie)) return `${item.descripcion}: la serie «${serie}» está repetida.`;
      vistas.add(serie);
    }
    if (producto) registradas.set(producto, vistas);
  }
  return hayUnidades ? "" : "Indica al menos una cantidad recibida mayor que cero.";
}
