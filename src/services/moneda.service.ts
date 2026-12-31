import api from "./api";

export interface Moneda {
  id: number;
  codigo: string;
  simbolo: string;
}

export async function getMonedas(): Promise<Moneda[]> {
  const response = await api.get("/monedas");

  return response.data;
}