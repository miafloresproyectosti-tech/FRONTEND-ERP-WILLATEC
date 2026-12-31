import api from "./api";

export interface TipoCliente {
  id: number;
  nombre: string;
}

export async function getTiposClientes(): Promise<TipoCliente[]> {
  const response = await api.get("/tipo-clientes");

  return response.data;
}