export const secciones = {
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
export type Reporte = {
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
export const grupos = Object.keys(secciones) as Grupo[];
export const aviso =
  "Cálculo referencial basado en una fórmula provisional. No representa una determinación oficial de obligaciones tributarias ante SUNAT.";
export const celdas = (fila: Fila) => [
  fila.tipo,
  fila.numero,
  fila.tercero,
  fila.fecha,
  fila.moneda,
  fila.original,
  fila.credito,
  fila.pen,
];
export const columnas = [
  "Tipo",
  "Comprobante",
  "Cliente o proveedor",
  "Emisión",
  "Moneda",
  "Original",
  "Notas de crédito",
  "PEN",
];

export async function generarEstimacionXlsx(reporte: Reporte) {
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
  return libro.xlsx.writeBuffer();
}
