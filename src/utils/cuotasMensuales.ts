export function generarCuotasMensuales(saldo: number, cantidad: number, primeraFecha: string) {
  const centavos = Math.round(saldo * 100);
  if (!Number.isSafeInteger(centavos) || !Number.isInteger(cantidad) ||
      cantidad < 1 || cantidad > 120 || cantidad > centavos ||
      !/^\d{4}-\d{2}-\d{2}$/.test(primeraFecha)) return [];

  const [anio, mes, dia] = primeraFecha.split("-").map(Number);
  if (anio < 1000 || mes < 1 || mes > 12 || dia < 1 ||
      dia > new Date(Date.UTC(anio, mes, 0)).getUTCDate() ||
      anio + Math.floor((mes + cantidad - 2) / 12) > 9999) return [];

  const base = Math.floor(centavos / cantidad);
  const resto = centavos % cantidad;
  return Array.from({ length: cantidad }, (_, indice) => {
    // Partir siempre del día original para recuperarlo después de febrero.
    const fecha = new Date(Date.UTC(anio, mes + indice, 0));
    fecha.setUTCDate(Math.min(dia, fecha.getUTCDate()));
    const importe = base + (indice >= cantidad - resto ? 1 : 0);
    return { importe: (importe / 100).toFixed(2), vencimiento: fecha.toISOString().slice(0, 10) };
  });
}
