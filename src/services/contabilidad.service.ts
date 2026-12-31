import api from "./api";

export async function definirVencimientoComprobante(id: number, fecha_vencimiento: string) {
  const response = await api.patch<Comprobante>(`/contabilidad/comprobantes/${id}/vencimiento`, { fecha_vencimiento });
  return response.data;
}

export interface Pagination<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface Comprobante {
  conversion_pen?: { fecha_registro: string; fecha: string | null; fuente: string; venta: string; total_pen: string } | null;
  id: number;
  tipo_operacion: "compra" | "venta" | "gasto";
  categoria_gasto?: string | null;
  centro_costo?: string | null;
  tipo_comprobante: string;
  serie: string;
  numero: string;
  fecha_emision?: string | null;
  fecha_vencimiento?: string | null;
  fecha_vencimiento_origen?: string | null;
  condicion_pago?: string | null;
  detraccion_porcentaje?: number | string | null;
  detraccion_monto_original?: number | string | null;
  emisor_nombre?: string | null;
  receptor_nombre?: string | null;
  total: number | string;
  estado: string;
  items?: any[];
  proveedor?: any;
  cliente?: any;
  compra?: any;
  oc_recibida?: any;
  moneda?: any;
  cuenta_por_pagar_id?: number | null;
  cuenta_por_cobrar_id?: number | null;
  cuenta_por_pagar?: { id: number } | null;
  cuenta_por_cobrar?: { id: number } | null;
  archivo_path?: string | null;
  archivo_url?: string | null;
  notas_credito?: any[];
}

export interface CuentaPorPagar {
  fecha_emision?: string | null;
  id: number;
  tipo_cuenta?: "proveedor" | "devolucion";
  beneficiario?: string | null;
  comision_origen?: number | string;
  numero_cuotas?: number | null;
  calendario_cuotas?: Array<{ numero: number; vencimiento: string; importe: number; saldo: number }>;
  comprobante_id: number | null;
  comprobante?: Comprobante | null;
  compra?: { id: number; numero?: string; proveedor?: any } | null;
  proveedor?: any;
  total: number | string;
  monto_pagado: number | string;
  saldo: number | string;
  estado: string;
  fecha_vencimiento?: string | null;
  fecha_estimada_pago?: string | null;
  condicion_pago?: string | null;
  dias_retraso?: number;
  estado_operativo?: string | null;
  detraccion_monto_original?: number | string;
  detraccion_monto_programado?: number | string;
  detraccion_fecha_programada?: string | null;
  fecha_vencimiento_origen?: "comprobante" | "credito_proveedor" | "contado" | "sin_fecha";
  pagos?: any[];
  cheques?: Cheque[];
  prorrogas?: Array<{ id: number; fecha_anterior: string; fecha_nueva: string; motivo: string; creado_por?: any }>;
  moneda?: any;
}

export interface CuentaPorCobrar {
  entidad_estado?: boolean;
  cobranza_automatica?: boolean;
  correo_cobranza?: string | null;
  fecha_emision?: string | null;
  id: number;
  comprobante_id: number;
  comprobante?: Comprobante;
  cliente?: any;
  oc_recibida?: any;
  total: number | string;
  monto_cobrado: number | string;
  saldo: number | string;
  estado: string;
  fecha_vencimiento?: string | null;
  fecha_estimada_pago?: string | null;
  dias_retraso?: number;
  estado_operativo?: string | null;
  detraccion_monto_original?: number | string;
  detraccion_monto_programado?: number | string;
  detraccion_fecha_programada?: string | null;
  cobros?: any[];
  moneda?: any;
}

export interface Banco { id: number; nombre: string; activo: boolean; }
export interface Cheque {
  moneda?: { simbolo?: string; codigo?: string } | null;
  creado_por?: { nombres?: string; apellidos?: string } | null;
  evidencia_path?: string | null;
  evidencia_nombre?: string | null;
  id: number;
  banco_id: number;
  numero: string;
  proveedor_id?: number | null;
  monto: number | string;
  fecha_emision: string;
  fecha_cheque: string;
  fecha_entrega?: string | null;
  fecha_cobro?: string | null;
  estado: "registrado" | "entregado" | "cobrado" | "anulado" | "devuelto";
  observacion?: string | null;
  banco?: Banco;
  proveedor?: any;
  aplicaciones?: Array<{ cuenta_por_pagar_id?: number; compra_id?: number; monto_aplicado?: number | string }>;
  cuentas_por_pagar?: Array<{ id: number; pivot?: { monto_aplicado?: string | number; compra_id?: number | null }; compra?: { numero?: string } | null; comprobante?: { serie?: string; numero?: string } | null }>;
}

const normalizePagination = <T>(payload: any): Pagination<T> => ({
  data: Array.isArray(payload?.data) ? payload.data : [],
  current_page: Number(payload?.current_page || 1),
  last_page: Number(payload?.last_page || 1),
  per_page: Number(payload?.per_page || 10),
  total: Number(payload?.total || 0),
});

export async function getComprobantes(filters: Record<string, any> = {}) {
  const response = await api.get("/contabilidad/comprobantes", {
    params: {
      transferencia_pendiente: filters.transferenciaPendiente ? 1 : undefined,
      page: filters.page,
      per_page: filters.perPage,
      buscar: filters.search || undefined,
      estado: filters.estado && filters.estado !== "todos" ? filters.estado : undefined,
      tipo_operacion:
        filters.tipoOperacion && filters.tipoOperacion !== "todos" ? filters.tipoOperacion : undefined,
    },
  });

  return { ...normalizePagination<Comprobante>(response.data), monedas: (response.data.monedas ?? []) as { id: number; codigo: string }[] };
}

export async function getComprobante(id: number | string) {
  const response = await api.get(`/contabilidad/comprobantes/${id}`);
  return response.data as Comprobante;
}

export async function createComprobante(payload: any) {
  const response = await api.post("/contabilidad/comprobantes", payload);
  return response.data as Comprobante;
}

export async function createManualComprobante(payload: FormData) {
  const response = await api.post("/contabilidad/comprobantes/manual", payload, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data as Comprobante;
}

export async function anularComprobante(id: number | string) {
  const response = await api.patch(`/contabilidad/comprobantes/${id}/anular`);
  return response.data as Comprobante;
}

export async function registrarNotaCredito(id: number | string, payload: FormData) {
  const response = await api.post(`/contabilidad/comprobantes/${id}/notas-credito`, payload, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data as Comprobante;
}

export async function previewXmlComprobante(file: File) {
  const formData = new FormData();
  formData.append("xml", file);

  const response = await api.post("/contabilidad/comprobantes/preview-xml", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

  return response.data;
}

export async function generarCuentaPorPagar(comprobanteId: number | string, payload: any = {}) {
  const response = await api.post(`/contabilidad/comprobantes/${comprobanteId}/cuenta-por-pagar`, payload);
  return response.data as CuentaPorPagar;
}

export async function generarCuentaPorCobrar(comprobanteId: number | string, payload: any = {}) {
  const response = await api.post(`/contabilidad/comprobantes/${comprobanteId}/cuenta-por-cobrar`, payload);
  return response.data as CuentaPorCobrar;
}

export async function getCuentasPorPagar(filters: Record<string, any> = {}) {
  const response = await api.get("/contabilidad/cuentas-por-pagar", {
    params: {
      anio: filters.anio || undefined,
      mes: filters.mes || undefined,
      page: filters.page,
      per_page: filters.perPage,
      buscar: filters.search || undefined,
      estado: filters.estado && filters.estado !== "todos" ? filters.estado : undefined,
      tipo_operacion: filters.tipoOperacion && filters.tipoOperacion !== "todos" ? filters.tipoOperacion : undefined,
    },
  });

  return normalizePagination<CuentaPorPagar>(response.data);
}

export async function getCuentaPorPagar(id: number | string) {
  const response = await api.get(`/contabilidad/cuentas-por-pagar/${id}`);
  return response.data as CuentaPorPagar;
}

export async function registrarPago(cuentaId: number | string, payload: Record<string, unknown>) {
  const url = "/contabilidad/cuentas-por-pagar/" + cuentaId + "/pagos";
  const response = payload.constancia instanceof File
    ? await api.postForm(url, payload)
    : await api.post(url, payload);
  return response.data as CuentaPorPagar;
}

export async function actualizarSeguimientoCuentaPorPagar(cuentaId: number | string, payload: any) {
  const response = await api.patch(`/contabilidad/cuentas-por-pagar/${cuentaId}/seguimiento`, payload);
  return response.data as CuentaPorPagar;
}

export async function ampliarVencimientoCuentaPorPagar(cuentaId: number | string, payload: { fecha_nueva: string; motivo: string }) {
  const response = await api.post(`/contabilidad/cuentas-por-pagar/${cuentaId}/ampliar-vencimiento`, payload);
  return response.data as CuentaPorPagar;
}

export async function getCuentasPorCobrar(filters: Record<string, any> = {}) {
  const response = await api.get("/contabilidad/cuentas-por-cobrar", {
    params: {
      anio: filters.anio || undefined,
      mes: filters.mes || undefined,
      page: filters.page,
      per_page: filters.perPage,
      buscar: filters.search || undefined,
      estado: filters.estado && filters.estado !== "todos" ? filters.estado : undefined,
    },
  });

  return normalizePagination<CuentaPorCobrar>(response.data);
}

export async function getCuentaPorCobrar(id: number | string) {
  const response = await api.get(`/contabilidad/cuentas-por-cobrar/${id}`);
  return response.data as CuentaPorCobrar;
}

export async function registrarCobro(cuentaId: number | string, payload: Record<string, unknown>) {
  const url = "/contabilidad/cuentas-por-cobrar/" + cuentaId + "/cobros";
  const response = payload.constancia instanceof File
    ? await api.postForm(url, payload)
    : await api.post(url, payload);
  return response.data as CuentaPorCobrar;
}

export async function ampliarPlazoCobro(id: number, fecha_nueva: string, motivo: string, cuota?: number) {
  const { data } = await api.post<CuentaPorCobrar>("/contabilidad/cuentas-por-cobrar/" + id + "/ampliar-vencimiento", {
    fecha_nueva, motivo, cuota,
  });
  return data;
}

export async function actualizarSeguimientoCuentaPorCobrar(cuentaId: number | string, payload: any) {
  const response = await api.patch(`/contabilidad/cuentas-por-cobrar/${cuentaId}/seguimiento`, payload);
  return response.data as CuentaPorCobrar;
}

export async function getAlertasOperativas() {
  const response = await api.get("/operaciones/alertas");
  return response.data as {
    data: Array<{ codigo: string; titulo: string; total: number; action_url?: string; severidad?: "urgent" | "warning" | "info" }>;
    total_alertas: number;
  };
}

export async function getBancos() {
  const response = await api.get("/contabilidad/cheques/bancos");
  return response.data as Banco[];
}

export async function createBanco(nombre: string) {
  const response = await api.post("/contabilidad/cheques/bancos", { nombre });
  return response.data as Banco;
}

export async function getCheques(filters: Record<string, any> = {}) {
  const response = await api.get("/contabilidad/cheques", { params: {
    page: filters.page, per_page: filters.perPage, buscar: filters.search || undefined,
    estado: filters.estado && filters.estado !== "todos" ? filters.estado : undefined,
  }});
  return normalizePagination<Cheque>(response.data);
}

export async function createCheque(payload: Record<string, any>) {
  const response = await api.post("/contabilidad/cheques", payload);
  return response.data as Cheque;
}

export async function updateChequeStatus(id: number, payload: Record<string, any>) {
  const response = await api.patch(`/contabilidad/cheques/${id}/estado`, payload);
  return response.data as Cheque;
}

export async function uploadChequeEvidence(id: number, file: File) {
  const form = new FormData(); form.append("evidencia", file);
  const response = await api.post(`/contabilidad/cheques/${id}/evidencia`, form, { headers: { "Content-Type": "multipart/form-data" } });
  return response.data as Cheque;
}

export async function deleteCheque(id: number) {
  await api.delete(`/contabilidad/cheques/${id}`);
}
