import type { Moneda } from "../services/moneda.service";

export const getMonedaById = (
  monedas: Moneda[],
  id: number | string | null | undefined,
): Moneda | undefined => {
  if (id == null || id === "") return undefined;

  return monedas.find((moneda) => Number(moneda.id) === Number(id));
};

export const getMonedaByCodigo = (
  monedas: Moneda[],
  codigo: string,
): Moneda | undefined => {
  return monedas.find(
    (moneda) => moneda.codigo.toUpperCase() === codigo.toUpperCase(),
  );
};

export const getMonedaId = (
  monedas: Moneda[],
  codigo: string,
): number | null => {
  return getMonedaByCodigo(monedas, codigo)?.id ?? null;
};

export const getMonedaCodigo = (
  monedas: Moneda[],
  id: number | string | null | undefined,
): string | null => {
  return getMonedaById(monedas, id)?.codigo ?? null;
};

export const getMonedaSimbolo = (
  monedas: Moneda[],
  id: number | string | null | undefined,
): string => {
  return getMonedaById(monedas, id)?.simbolo ?? "";
};

export const normalizarCodigoMoneda = (
  moneda?: string | { codigo?: string | null } | null,
): string | null => {
  const codigo = typeof moneda === "string" ? moneda : moneda?.codigo;

  const normalizado = String(codigo ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (["PEN", "SOLES", "S/", "S/."].includes(normalizado)) {
    return "PEN";
  }

  if (["USD", "DOLAR", "DOLARES", "$"].includes(normalizado)) {
    return "USD";
  }

  if (["EUR", "EURO", "EUROS", "€"].includes(normalizado)) {
    return "EUR";
  }

  return normalizado || null;
};

export const getSimboloPorCodigo = (
  codigo: string | null | undefined,
): string => {
  switch (normalizarCodigoMoneda(codigo)) {
    case "PEN":
      return "S/";

    case "USD":
      return "$";

    case "EUR":
      return "€";

    default:
      return codigo || "";
  }
};
