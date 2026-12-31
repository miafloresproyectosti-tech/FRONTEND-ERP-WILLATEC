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
  id: number;
  fecha: string;
  fecha_registro: string | null;
  tc: { fecha: string | null; compra: string | null; venta: string; fuente: string } | null;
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
  tipo_cambio: string | null;
  igv_ventas: number;
  igv_egresos: number;
  ventas_sin_igv: number;
  egresos_sin_igv: number;
  anio: number;
  mes: number | null;
  generado_en: string;
  generado_por: string;
  referencial: boolean;
  historicos: number;
};
export const grupos = Object.keys(secciones) as Grupo[];
export const aviso =
  "Estimación aproximada para operaciones gravadas al 18 % con IGV incluido. IGV = total × 18 / 118. El cierre BCRP anterior al registro es referencial. El resultado puede diferir de la declaración ante SUNAT.";
export const celdas = (fila: Fila) => [
  fila.tipo,
  fila.numero,
  fila.tercero,
  fila.fecha,
  fila.moneda,
  fila.original,
  fila.credito,
  fila.pen,
  fila.tc ? fila.fecha_registro : "",
  fila.tc?.fuente ?? "",
  fila.tc?.fecha ?? "",
  fila.tc?.compra ? Number(fila.tc.compra) : "",
  fila.tc ? Number(fila.tc.venta) : "",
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
  "Día de registro",
  "Fuente TC",
  "Cierre",
  "TC compra",
  "TC venta aplicado",
];

export async function generarEstimacionXlsx(reporte: Reporte) {
  const { Workbook } = await import("exceljs");
  const libro = new Workbook();
  const azul = "FF15325A";
  const blanco = "FFFFFFFF";
  const suave = "FFF0F5FB";
  const soles = '"S/ "#,##0.00;[Red]-"S/ "#,##0.00;"S/ "0.00';
  const periodo = reporte.mes
    ? new Date(reporte.anio, reporte.mes - 1, 1).toLocaleDateString("es-PE", { month: "long", year: "numeric" })
    : "Año " + reporte.anio;
  const cambio = reporte.tipo_cambio ? "TC manual para " + reporte.historicos + " históricos · " + reporte.tipo_cambio : "TC guardado por comprobante";
  const crearHoja = (nombre: string, anchos: number[], color: string) => {
    const hoja = libro.addWorksheet(nombre, {
      properties: { tabColor: { argb: color } },
      views: [{ showGridLines: false }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true },
    });
    hoja.columns = anchos.map((width) => ({ width }));
    hoja.headerFooter.oddFooter = "&LWillatec   /   " + nombre + "&RPágina &P de &N";
    return hoja;
  };

  function banda(hoja: import("exceljs").Worksheet, rango: string, texto: string | number,
    fondo: string, color: string, tamano = 11, negrita = false, altura = 26) {
    hoja.mergeCells(rango);
    const celda = hoja.getCell(rango.split(":")[0]);
    celda.value = texto;
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fondo } };
    celda.font = { name: "Calibri", size: tamano, bold: negrita, color: { argb: color } };
    celda.alignment = { vertical: "middle", horizontal: typeof texto === "number" ? "right" : "left", indent: 1, wrapText: true };
    hoja.getRow(Number(celda.row)).height = altura;
    return celda;
  }

  const resumen = crearHoja("Resumen", [19, 19, 19, 19, 19, 19], azul);
  banda(resumen, "A1:F1", "Estimación referencial SUNAT", azul, blanco, 18, true, 40);
  banda(resumen, "A2:C2", "Período · " + periodo, suave, azul, 12, true);
  banda(resumen, "D2:F2", cambio, suave, azul, 12, true);
  banda(resumen, "A3:C3", "Generado el " + reporte.generado_en, blanco, azul, 10, false, 32);
  banda(resumen, "D3:F3", "Por " + reporte.generado_por, blanco, azul, 10, false, 32);
  banda(resumen, "A4:F4", "Comprobantes convertidos de USD a PEN: " + reporte.convertidos, blanco, azul);
  resumen.getRow(5).height = 9;
  banda(resumen, "A6:D6", "Concepto", azul, blanco, 11, true);
  banda(resumen, "E6:F6", "Importe en soles", azul, blanco, 11, true).alignment = { horizontal: "right", vertical: "middle", indent: 1 };
  const conceptos = [
    ...grupos.map((grupo) => ({ nombre: secciones[grupo], monto: reporte.totales[grupo] })),
    { nombre: "Compras + gastos", monto: reporte.egresos },
    { nombre: "Ventas sin IGV estimado", monto: reporte.ventas_sin_igv },
    { nombre: "Compras y gastos sin IGV estimado", monto: reporte.egresos_sin_igv },
    { nombre: "IGV de ventas incluido (18/118)", monto: reporte.igv_ventas },
    { nombre: "IGV de compras y gastos incluido (18/118)", monto: reporte.igv_egresos },
    { nombre: reporte.resultado < 0 ? "Diferencia a favor estimada" : "Pago aproximado a SUNAT", monto: reporte.resultado },
  ];
  conceptos.forEach(({ nombre, monto }, i) => {
    const fila = i + 7;
    const destacado = i === conceptos.length - 1;
    const fondo = destacado ? "FFDBEAFE" : i % 2 ? suave : blanco;
    const color = destacado && monto < 0 ? "FF991B1B" : azul;
    const alto = destacado ? 38 : 28;
    banda(resumen, "A" + fila + ":D" + fila, nombre, fondo, azul, destacado ? 14 : 11, i >= 3, alto);
    banda(resumen, "E" + fila + ":F" + fila, monto, fondo, color, destacado ? 16 : 12, i >= 3, alto).numFmt = soles;
  });
  banda(resumen, "A16:F16", "Diferencia aproximada = IGV de ventas − IGV de compras y gastos", suave, azul);
  resumen.getRow(17).height = 10;
  banda(resumen, "A18:F18", aviso, "FFFFF5D9", "FF804500", 11, false, 54);

  function agregar(nombre: string, filas: Fila[], total: number | null, color: string) {
    const hoja = crearHoja(nombre, [11, 23, 36, 16, 13, 20, 21, 22, 20, 20, 17, 16, 24], color);
    hoja.views = [{ state: "frozen", ySplit: 4, showGridLines: false }];
    hoja.pageSetup.printTitlesRow = "1:4";
    banda(hoja, "A1:M1", nombre + "   /   " + periodo, azul, blanco, 16, true, 36);
    banda(hoja, "A2:E2", cambio + "   ·   Comprobantes: " + filas.length, suave, azul);
    banda(hoja, "F2:M2", total === null ? "Conversión aplicada" : "Total neto en soles", suave, azul, 11, true);
    banda(hoja, "A3:E3", "Importes originales y notas de crédito en la moneda del comprobante.", blanco, azul, 10);
    if (total === null) {
      banda(hoja, "F3:M3", "Total en soles − notas convertidas", suave, azul, 11, true);
    } else {
      banda(hoja, "F3:M3", total, suave, azul, 14, true).numFmt = soles;
    }
    const encabezado = hoja.addRow([...columnas.slice(0, 7), "Neto en soles", ...columnas.slice(8)]);
    encabezado.height = 30;
    encabezado.eachCell((celda, i) => {
      celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
      celda.font = { name: "Calibri", bold: true, color: { argb: blanco } };
      celda.alignment = { horizontal: i >= 6 ? "right" : "left", vertical: "middle", indent: 1 };
    });
    if (!filas.length) {
      banda(hoja, "A5:M5", "Sin comprobantes en este período.", suave, azul, 11, false, 32);
      return;
    }
    hoja.autoFilter = "A4:M" + (filas.length + 4);
    filas.forEach((fila, indice) => {
      const valores = celdas(fila);
      if (fila.fecha && /^\d{4}-\d{2}-\d{2}$/.test(fila.fecha)) {
        valores[3] = Date.parse(fila.fecha) / 86400000 + 25569;
      }
      const row = hoja.addRow(valores);
      row.height = Math.max(28, 17 * Math.ceil((fila.tercero || "").length / 33));
      row.eachCell({ includeEmpty: true }, (celda, i) => {
        celda.font = { name: "Calibri", size: 11, bold: i === 8, color: { argb: azul } };
        celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: indice % 2 ? suave : blanco } };
        celda.alignment = { vertical: "middle", horizontal: i >= 6 ? "right" : "left", wrapText: i === 3, indent: 1 };
        if (i === 4) celda.numFmt = "dd/mm/yyyy";
        if (i === 6 || i === 7) celda.numFmt = '#,##0.00;[Red]-#,##0.00;0.00';
        if (i === 8) celda.numFmt = soles;
        if (i === 12 || i === 13) celda.numFmt = '0.000###';
      });
    });
  }

  const colores = { venta: "FF08785F", compra: "FF2056A5", gasto: "FF6745A5" };
  grupos.forEach((grupo) => agregar(secciones[grupo], reporte.grupos[grupo], reporte.totales[grupo], colores[grupo]));
  const conversiones = grupos.flatMap((grupo) => reporte.grupos[grupo]).filter((fila) => fila.moneda === "USD");
  agregar("Conversiones USD a PEN", conversiones, null, "FF126A80");
  return libro.xlsx.writeBuffer();
}
