import type { Moneda } from "../services/moneda.service";
import { getMonedaId, getMonedaCodigo } from "./monedas";

export interface PlantillaDescriptor {
  nombre?: string | null;
  formato_pdf?: string | null;
  codigo_moneda?: string | null;
  moneda_id?: number | null;
}

const normalizeDescriptor = (plantilla?: PlantillaDescriptor | null) =>
  [plantilla?.nombre, plantilla?.formato_pdf, plantilla?.codigo_moneda]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

export const isPlantillaAlquiler = (plantilla?: PlantillaDescriptor | null) => {
  const descriptor = normalizeDescriptor(plantilla);

  if (!descriptor) return false;

  return (
    descriptor.includes("ALQUILER") ||
    (descriptor.includes("GSD") &&
      (descriptor.includes("ESTADO") || descriptor.includes("PRIVADO")))
  );
};

export const getPlantillaDisplayName = (plantilla: PlantillaDescriptor) => {
  const nombre = plantilla.nombre || "";
  const descriptor = normalizeDescriptor(plantilla);

  if (!descriptor.includes("GSD")) return nombre;
  if (descriptor.includes("ESTADO")) return "ALQUILER ESTADO";
  if (descriptor.includes("PRIVADO")) return "ALQUILER PRIVADO";

  return nombre;
};

export const detectPlantillaMonedaId = (
  plantilla: PlantillaDescriptor | null | undefined,
  monedas: Moneda[],
): number | null => {
  if (!plantilla) return null;

  if (isPlantillaAlquiler(plantilla)) {
    return getMonedaId(monedas, "PEN");
  }

  const codigo = getMonedaCodigo(monedas, plantilla.moneda_id);

  if (codigo === "PEN" || codigo === "USD") {
    return getMonedaId(monedas, codigo);
  }

  const descriptor = normalizeDescriptor(plantilla);

  if (descriptor.includes("DOLAR") || descriptor.includes("USD")) {
    return getMonedaId(monedas, "USD");
  }

  if (
    descriptor.includes("SOLES") ||
    descriptor.includes("PEN") ||
    descriptor.includes("S/")
  ) {
    return getMonedaId(monedas, "PEN");
  }

  return null;
};
