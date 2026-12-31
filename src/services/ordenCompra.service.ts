import api from "./api";

export type OcRecibidaEstado =
  | "pendiente"
  | "en_proceso"
  | "por_entrega"
  | "atendido"
  | "cancelado";

export type OcEmitidaEstado = "emitida" | "pendiente" | "en_proceso" | "atendido";

export interface OcPagination<T> {
  data: T[];
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
  from?: number;
  to?: number;
  summary?: {
    total?: number;
    documentos_pendientes?: number;
    atendidas?: number;
  };
}

export interface OcPreviewItem {
  id: number;
  cotizacion_item_id?: number;
  descripcion?: string;
  producto?: string;
  cantidad?: number | string;
  cantidad_cotizada?: number | string;
  cantidad_registrada_oc?: number | string;
  cantidad_disponible?: number | string;
  cantidad_pendiente?: number | string;
  cantidad_recibida?: number | string;
  precio_unitario?: number | string;
  costo_base?: number | string;
  costo_unitario?: number | string;
  proveedor?: string | null;
  proveedores?: Array<{
    id?: number | string | null;
    proveedor_id?: number | string | null;
    nombre: string;
    precio?: number | string | null;
  }>;
}

export interface OcPreview {
  cotizacion?: {
    id?: number;
    numero?: string;
    cliente_nombre?: string;
    titulo?: string;
    total?: number | string;
    estado?: string;
    estado_nombre?: string;
    estado_cotizacion_id?: number | string;
    moneda?: string | {
      id?: number | string;
      codigo?: string | null;
      simbolo?: string | null;
    } | null;
  };
  items: OcPreviewItem[];
  proveedores?: string[];
}

export interface MonedaOc {
  id?: number | string;
  codigo: string;
  simbolo?: string | null;
}

export interface OcDocumentoAdicional {
  id: number;
  oc_recibida_id?: number | string | null;
  oc_emitida_id?: number | string | null;
  nombre_original?: string | null;
  path?: string | null;
  url?: string | null;
  mime_type?: string | null;
  size?: number | string | null;
  created_by?: number | string | null;
  created_at?: string | null;
}

export interface OcRecibida {
  cliente_nombre?: string;
  estado_logistico?: string;
  disponibilidad_referencial?: boolean | number | null;
  id: number;
  numero?: string;
  user_id?: number | string;
  cotizacion_id?: number;
  cotizacion?: {
    id?: number;
    numero?: string;
    cliente_nombre?: string;
    titulo?: string;
    total?: number | string;
    moneda_id?: number | string | null;
    moneda?: string | {
      id?: number | string;
      codigo?: string | null;
      simbolo?: string | null;
    } | null;
    estado_cotizacion_id?: number | string;
    estado_cotizacion?: {
      id?: number | string;
      nombre?: string | null;
    } | null;
    cliente?: {
      nombre?: string;
    };
  };
  usuario?: {
    id?: number | string;
    nombres?: string | null;
    apellidos?: string | null;
    email?: string | null;
  } | null;
  fecha_recepcion?: string;
  observaciones?: string | null;
  orden_compra_cliente_path?: string | null;
  orden_compra_cliente_nombre_original?: string | null;
  orden_compra_cliente_uploaded_by?: number | string | null;
  guia_emision_path?: string | null;
  guia_emision_nombre_original?: string | null;
  guia_emision_uploaded_by?: number | string | null;
  factura_numero?: string | null;
  factura_path?: string | null;
  factura_nombre_original?: string | null;
  factura_uploaded_by?: number | string | null;
  estado: OcRecibidaEstado | string;
  documentos_completos?: boolean;
  documentos_faltantes?: string[];
  documentos_adicionales?: OcDocumentoAdicional[];
  items_count?: number | string;
  total_items?: number | string;
  items?: OcRecibidaItem[];
  requerimientos_compra?: Array<{
    id: number;
    estado?: string;
    items?: Array<{ id: number; oc_recibida_item_id?: number | null }>;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface OcRecibidaItem {
  seleccionado?: boolean;
  id: number;
  cotizacion_item_id?: number;
  descripcion?: string;
  producto?: string;
  cantidad_recibida?: number | string;
  producto_inventario_id?: number | null;
  stock_cubierto?: boolean;
  cantidad_preparable?: number;
  cantidad_pendiente_preparacion?: number;
  cantidad_reservada_propia?: number;
  comprado?: boolean;
  entregado?: boolean;
  cotizacion_item?: {
    id?: number;
    producto_id?: number | string | null;
    producto?: {
      id?: number;
      nombre?: string | null;
      controla_series?: boolean;
      series?: {
        id: number;
        producto_id?: number;
        serie?: string | null;
        factura_numero?: string | null;
        estado?: string | null;
        fecha_ingreso?: string | null;
        fecha_salida?: string | null;
        oc_recibida_id?: number | string | null;
        cotizacion_item_id?: number | string | null;
      }[];
    } | null;
  } | null;
}

export interface OcAtencionSerie {
  id: number;
  serie?: string | null;
  estado?: string | null;
  factura_numero?: string | null;
}

export interface OcAtencionItem {
  id: number;
  oc_atencion_id?: number;
  oc_recibida_item_id?: number;
  producto_id?: number | string | null;
  descripcion?: string | null;
  codigo?: string | null;
  marca?: string | null;
  unidad_medida?: string | null;
  cantidad?: number | string;
  cantidad_entregada?: number | string;
  inventario_movimiento_id?: number | string | null;
  estado?: string;
  series?: OcAtencionSerie[];
}

export interface OcAtencion {
  receptor_entrega?: string | null;
  lugar_entrega?: string | null;
  evidencia_entrega_path?: string | null;
  id: number;
  oc_recibida_id?: number;
  numero?: string;
  fecha_atencion?: string | null;
  estado?: "borrador" | "preparando" | "despachado" | "entregado" | "cancelado" | string;
  tipo_atencion?: string | null;
  observacion?: string | null;
  preparado_por?: number | string | null;
  entregado_por?: number | string | null;
  fecha_entrega?: string | null;
  created_by?: number | string | null;
  items?: OcAtencionItem[];
}

export interface OcEmitida {
  id: number;
  numero?: string;
  user_id?: number | string;
  cotizacion_id?: number;
  cotizacion?: {
    id?: number;
    numero?: string;
    cliente_nombre?: string;
    titulo?: string;
    estado_cotizacion_id?: number | string;
    cliente?: {
      nombre?: string;
    };
  };
  proveedor?: string;
  proveedor_id?: number | string | null;
  proveedor_ruc?: string | null;
  proveedor_direccion?: string | null;
  proveedor_telefono?: string | null;
  proveedor_contacto?: string | null;
  proveedor_correo?: string | null;
  fecha_emision?: string;
  observaciones?: string | null;
  mostrar_referencia_cotizacion?: boolean;
  moneda?: string | null;
  factura_path?: string | null;
  factura_uploaded_by?: number | string | null;
  comprobante_pago_path?: string | null;
  comprobante_pago_uploaded_by?: number | string | null;
  estado: OcEmitidaEstado | string;
  subtotal?: number | string;
  igv?: number | string;
  total?: number | string;
  documentos_completos?: boolean;
  documentos_faltantes?: string[];
  documentos_adicionales?: OcDocumentoAdicional[];
  pdf_url?: string;
  items?: OcEmitidaItem[];
}

export interface OcEmitidaItem {
  id: number;
  cotizacion_item_id?: number;
  descripcion?: string;
  producto?: string;
  cantidad?: number | string;
  precio_unitario?: number | string;
  subtotal?: number | string;
}

export interface CreateOcRecibidaPayload {
  cotizacion_id: number;
  fecha_recepcion: string;
  observaciones?: string;
  items: Array<{
    cotizacion_item_id: number;
    seleccionado: boolean;
    cantidad_recibida: number;
  }>;
  orden_compra_cliente?: File | null;
  guia_emision?: File | null;
  factura_numero?: string;
  factura?: File | null;
}

export interface CreateOcEmitidaPayload {
  cotizacion_id: number;
  proveedor: string;
  proveedor_id?: number | null;
  moneda?: string;
  fecha_emision: string;
  observaciones?: string;
  mostrar_referencia_cotizacion?: boolean;
  items: Array<{
    cotizacion_item_id: number;
    cantidad: number;
    precio_unitario: number;
  }>;
}

export interface UpdateOcRecibidaItemsPayload {
  items: Array<{
    id: number;
    comprado: boolean;
    entregado: boolean;
    producto_serie_ids?: number[];
  }>;
}

export interface CreateOcAtencionPayload {
  fecha_atencion?: string;
  tipo_atencion?: string;
  observacion?: string;
  items: Array<{
    oc_recibida_item_id: number;
    cantidad: number;
    producto_serie_ids?: number[];
  }>;
}

export interface ConfirmOcAtencionPayload {
  fecha_entrega?: string;
  observacion?: string;
}

export interface OcListParams {
  page?: number;
  search?: string;
  estado?: string;
  proveedor?: string;
  userId?: number | string;
  perPage?: number;
}

const normalizeList = <T>(payload: any): OcPagination<T> => {
  const source = payload?.data?.data ? payload.data : payload;
  const rows = Array.isArray(source?.data)
    ? source.data
    : Array.isArray(source)
      ? source
      : [];

  return {
    data: rows,
    current_page: source?.current_page ?? 1,
    last_page: source?.last_page ?? 1,
    per_page: source?.per_page,
    total: source?.total ?? rows.length,
    from: source?.from ?? (rows.length ? 1 : 0),
    to: source?.to ?? rows.length,
    summary: source?.summary,
  };
};

const firstString = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }

  return "";
};

const normalizeProveedorName = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return firstString(row.nombre, row.proveedor, row.razon_social, row.name, row.label);
  }

  return "";
};

const normalizeProveedorKey = (value: unknown) => {
  const raw = normalizeProveedorName(value);
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
};

const normalizeItemProveedores = (item: any) => {
  const rawProveedores = Array.isArray(item?.proveedores) ? item.proveedores : [];

  return rawProveedores
    .map((proveedor: any) => ({
      ...proveedor,
      id: proveedor?.id ?? proveedor?.proveedor_id ?? null,
      proveedor_id: proveedor?.proveedor_id ?? proveedor?.id ?? null,
      nombre: normalizeProveedorName(proveedor),
      precio: proveedor?.precio ?? proveedor?.precio_unitario ?? proveedor?.costo_base ?? null,
    }))
    .filter((proveedor: { nombre: string }) => proveedor.nombre)
    .reduce((acc: Array<{ nombre: string; precio: number | null }>, proveedor: any) => {
      const key = normalizeProveedorKey(proveedor.nombre);
      if (!acc.some((existing) => normalizeProveedorKey(existing.nombre) === key)) {
        acc.push(proveedor);
      }
      return acc;
    }, [] as Array<{ nombre: string; precio: number | null }>);
};

const normalizePreviewItem = (item: any): OcPreviewItem => {
  const source = item?.cotizacion_item ?? item?.item ?? item?.producto_cotizado ?? item;
  const proveedor = normalizeProveedorName(item?.proveedor ?? source?.proveedor);
  const proveedores = normalizeItemProveedores(source);
  const primaryProveedor = proveedores[0];

  return {
    ...source,
    ...item,
    id: Number(item?.id ?? item?.cotizacion_item_id ?? source?.id ?? 0),
    cotizacion_item_id: Number(item?.cotizacion_item_id ?? source?.cotizacion_item_id ?? source?.id ?? item?.id ?? 0),
    descripcion: firstString(item?.descripcion, source?.descripcion, item?.producto, source?.producto, item?.nombre, source?.nombre, item?.detalle, source?.detalle),
    producto: firstString(item?.producto, source?.producto, item?.descripcion, source?.descripcion, item?.nombre, source?.nombre),
    cantidad: item?.cantidad ?? item?.cantidad_cotizada ?? source?.cantidad,
    cantidad_cotizada: item?.cantidad_cotizada ?? source?.cantidad_cotizada ?? item?.cantidad ?? source?.cantidad,
    cantidad_registrada_oc: item?.cantidad_registrada_oc ?? source?.cantidad_registrada_oc,
    cantidad_pendiente: item?.cantidad_pendiente ?? source?.cantidad_pendiente,
    cantidad_disponible: item?.cantidad_disponible ?? source?.cantidad_disponible,
    proveedor: proveedor || primaryProveedor?.nombre || null,
    precio_unitario: item?.precio_unitario ?? item?.precio ?? item?.costo_unitario ?? item?.costo_base ?? primaryProveedor?.precio ?? source?.precio_unitario ?? source?.precio ?? source?.costo_unitario ?? source?.costo_base,
    costo_base: item?.costo_base ?? source?.costo_base,
    costo_unitario: item?.costo_unitario ?? source?.costo_unitario,
    proveedores,
  };
};

const normalizePreview = (payload: any): OcPreview => {
  const source = payload?.data ?? payload;
  const rawCotizacion = source?.cotizacion ?? source?.cotizacion_data ?? source;
  const cotizacion = {
    ...rawCotizacion,
    id: rawCotizacion?.id ?? source?.cotizacion_id ?? source?.id,
    numero: rawCotizacion?.numero ?? rawCotizacion?.codigo ?? source?.cotizacion_numero ?? source?.numero,
    cliente_nombre: rawCotizacion?.cliente_nombre ?? rawCotizacion?.cliente?.nombre ?? source?.cliente_nombre,
    titulo: rawCotizacion?.titulo ?? rawCotizacion?.nombre ?? source?.cotizacion_titulo ?? source?.titulo,
    estado: rawCotizacion?.estado ?? rawCotizacion?.estado_nombre ?? source?.estado ?? source?.cotizacion_estado,
    estado_nombre: rawCotizacion?.estado_nombre ?? rawCotizacion?.estado?.nombre ?? source?.estado_nombre,
    estado_cotizacion_id:
      rawCotizacion?.estado_cotizacion_id ??
      rawCotizacion?.estadoCotizacionId ??
      rawCotizacion?.estado_cotizacion?.id ??
      rawCotizacion?.estado?.id ??
      source?.estado_cotizacion_id ??
      source?.estadoCotizacionId ??
      source?.cotizacion_estado_id,
  };
  const items = source?.items ?? cotizacion?.items ?? [];
  const groupedProviderItems = Array.isArray(source?.proveedores)
    ? source.proveedores.flatMap((proveedor: any) => {
      const providerName = normalizeProveedorName(proveedor);
      const providerItems =
        proveedor?.items ??
        proveedor?.cotizacion_items ??
        proveedor?.productos ??
        proveedor?.productos_cotizados ??
        [];

      return Array.isArray(providerItems)
        ? providerItems.map((item: any) => ({
          ...item,
          proveedor: item?.proveedor ?? providerName,
          precio_unitario: item?.precio_unitario ?? item?.precio ?? item?.costo_base,
        }))
        : [];
    })
    : [];
  const rawItems = [
    ...(Array.isArray(items) ? items : []),
    ...groupedProviderItems,
  ];
  const itemRows = Array.from(
    rawItems
      .map(normalizePreviewItem)
      .reduce((acc: Map<string, OcPreviewItem>, item: OcPreviewItem) => {
        const key = `${item.cotizacion_item_id ?? item.id}-${normalizeProveedorKey(item.proveedor)}`;
        if (!acc.has(key)) acc.set(key, item);
        return acc;
      }, new Map<string, OcPreviewItem>())
      .values()
  );
  const proveedoresRaw = [
    ...(Array.isArray(source?.proveedores) ? source.proveedores.map(normalizeProveedorName) : []),
    ...itemRows.map((item) => item.proveedor || ""),
    ...itemRows.flatMap((item) => item.proveedores?.map((proveedor) => proveedor.nombre) || []),
  ].filter(Boolean);

  const proveedorMap = new Map<string, string>();
  proveedoresRaw.forEach((nombre) => {
    const key = normalizeProveedorKey(nombre);
    if (key && !proveedorMap.has(key)) proveedorMap.set(key, nombre.trim());
  });

  return {
    cotizacion,
    items: itemRows,
    proveedores: Array.from(proveedorMap.values()),
  };
};

const appendArrayFields = (
  formData: FormData,
  key: string,
  rows: Array<Record<string, string | number | boolean>>,
) => {
  rows.forEach((row, index) => {
    Object.entries(row).forEach(([field, value]) => {
      formData.append(`${key}[${index}][${field}]`, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
    });
  });
};

export async function getOcRecibidas(params: OcListParams = {}) {
  const response = await api.get("/oc-recibidas", {
    params: {
      page: params.page,
      search: params.search || undefined,
      estado: params.estado && params.estado !== "todos" ? params.estado : undefined,
      user_id: params.userId || undefined,
      per_page: params.perPage,
    },
  });

  return normalizeList<OcRecibida>(response.data);
}

export async function getOcRecibida(id: number | string) {
  const response = await api.get(`/oc-recibidas/${id}`);
  return (response.data?.oc_recibida ?? response.data?.data ?? response.data) as OcRecibida;
}

export async function updateOcRecibidaFecha(
  id: number | string,
  fechaRecepcion: string,
) {
  const response = await api.patch(`/oc-recibidas/${id}/fecha-recepcion`, {
    fecha_recepcion: fechaRecepcion,
  });
  return (response.data?.oc_recibida ?? response.data?.data ?? response.data) as OcRecibida;
}

export async function getOcRecibidaPreview(cotizacionId: number) {
  const response = await api.get(`/cotizaciones/${cotizacionId}/oc-recibida/preview`);
  return normalizePreview(response.data);
}

export async function createOcRecibida(payload: CreateOcRecibidaPayload) {
  const hasFiles = Boolean(payload.orden_compra_cliente || payload.guia_emision || payload.factura);

  if (hasFiles) {
    const formData = new FormData();
    formData.append("cotizacion_id", String(payload.cotizacion_id));
    formData.append("fecha_recepcion", payload.fecha_recepcion);
    if (payload.observaciones) formData.append("observaciones", payload.observaciones);
    appendArrayFields(formData, "items", payload.items);
    if (payload.orden_compra_cliente) {
      formData.append("orden_compra_cliente", payload.orden_compra_cliente);
    }
    if (payload.guia_emision) {
      formData.append("guia_emision", payload.guia_emision);
    }
    if (payload.factura) {
      formData.append("factura", payload.factura);
    }

    const response = await api.post("/oc-recibidas", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  }

  const response = await api.post("/oc-recibidas", {
    cotizacion_id: payload.cotizacion_id,
    fecha_recepcion: payload.fecha_recepcion,
    observaciones: payload.observaciones,
    items: payload.items,
  });

  return response.data;
}

export async function updateOcRecibidaItems(
  id: number | string,
  payload: UpdateOcRecibidaItemsPayload,
) {
  const response = await api.patch(`/oc-recibidas/${id}/items`, payload);
  return response.data;
}

export async function asociarProductoInternoOcRecibida(
  ocId: number | string,
  itemId: number | string,
  productoId: number | string,
) {
  const response = await api.patch(`/oc-recibidas/${ocId}/items/${itemId}/asociar-producto`, {
    producto_id: productoId,
  });

  return response.data;
}

export async function generarRequerimientoCompraDesdeOc(
  ocId: number | string,
  prioridad: "baja" | "normal" | "alta" | "urgente" = "normal",
) {
  const response = await api.post(`/oc-recibidas/${ocId}/requerimientos/generar`, {
    prioridad,
  });

  return response.data;
}

export async function cancelarOcRecibida(id: number | string) {
  const response = await api.patch(`/oc-recibidas/${id}/cancelar`);
  return response.data;
}

export async function uploadOcRecibidaDocumentos(
  id: number | string,
  files: { orden_compra_cliente?: File | null; guia_emision?: File | null; factura?: File | null; documentos_adicionales?: File[] },
) {
  const formData = new FormData();
  if (files.orden_compra_cliente) {
    formData.append("orden_compra_cliente", files.orden_compra_cliente);
  }
  if (files.guia_emision) {
    formData.append("guia_emision", files.guia_emision);
  }
  if (files.factura) {
    formData.append("factura", files.factura);
  }
  files.documentos_adicionales?.forEach((file) => {
    formData.append("documentos_adicionales[]", file);
  });

  const response = await api.post(`/oc-recibidas/${id}/documentos`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function deleteOcRecibidaDocumento(id: number | string, tipo: string) {
  const response = await api.delete(`/oc-recibidas/${id}/documentos/${tipo}`);
  return response.data;
}

export async function deleteOcRecibidaDocumentoAdicional(id: number | string, documentoId: number | string) {
  const response = await api.delete(`/oc-recibidas/${id}/documentos-adicionales/${documentoId}`);
  return response.data;
}

export async function getOcRecibidaAtenciones(id: number | string) {
  const response = await api.get(`/oc-recibidas/${id}/atenciones`);
  return (response.data?.data ?? []) as OcAtencion[];
}

export async function createOcAtencion(id: number | string, payload: CreateOcAtencionPayload) {
  const response = await api.post(`/oc-recibidas/${id}/atenciones`, payload);
  return response.data?.atencion as OcAtencion;
}

export async function getOcAtencion(id: number | string) {
  const response = await api.get(`/oc-atenciones/${id}`);
  return response.data?.atencion as OcAtencion;
}

export async function confirmarOcAtencion(id: number | string, payload: ConfirmOcAtencionPayload | FormData = {}) {
  if (payload instanceof FormData) payload.set("_method", "PATCH");
  const response = payload instanceof FormData
    ? await api.post(`/oc-atenciones/${id}/confirmar`, payload)
    : await api.patch(`/oc-atenciones/${id}/confirmar`, payload);
  return response.data?.atencion as OcAtencion;
}

export async function cancelarOcAtencion(id: number | string) {
  const response = await api.patch(`/oc-atenciones/${id}/cancelar`);
  return response.data?.atencion as OcAtencion;
}

export async function descargarEvidenciaOcAtencion(id: number) {
  const respuesta = await api.get<Blob>(`/oc-atenciones/${id}/evidencia`, { responseType: "blob" });
  const url = URL.createObjectURL(respuesta.data);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `entrega-${id}.${respuesta.data.type.split("/")[1] || "pdf"}`;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function getOcEmitidas(params: OcListParams = {}) {
  const response = await api.get("/oc-emitidas", {
    params: {
      page: params.page,
      search: params.search || undefined,
      proveedor: params.proveedor || undefined,
      user_id: params.userId || undefined,
      estado: params.estado && params.estado !== "todos" ? params.estado : undefined,
      per_page: params.perPage,
    },
  });

  return normalizeList<OcEmitida>(response.data);
}

export async function getOcEmitida(id: number | string) {
  const response = await api.get(`/oc-emitidas/${id}`);
  return (response.data?.oc_emitida ?? response.data?.data ?? response.data) as OcEmitida;
}

export async function getOcEmitidaPreview(cotizacionId: number) {
  const response = await api.get(`/cotizaciones/${cotizacionId}/oc-emitida/preview`);
  return normalizePreview(response.data);
}

export async function getOcEmitidaItems(cotizacionId: number, proveedor: string, proveedorId?: number | string | null) {
  const response = await api.get(`/cotizaciones/${cotizacionId}/oc-emitida/items`, {
    params: { proveedor, proveedor_id: proveedorId || undefined },
  });
  return normalizePreview(response.data);
}

export async function createOcEmitida(payload: CreateOcEmitidaPayload) {
  const response = await api.post("/oc-emitidas", payload);
  return response.data;
}

export async function updateOcEmitida(id: number | string, payload: CreateOcEmitidaPayload) {
  const response = await api.put(`/oc-emitidas/${id}`, payload);
  return response.data;
}

export async function getMonedasOc() {
  const response = await api.get("/monedas");
  const data = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.data?.data)
      ? response.data.data
      : [];

  return data.map((moneda: any) => ({
    id: moneda.id,
    codigo: String(moneda.codigo || moneda.code || "").toUpperCase(),
    simbolo: moneda.simbolo || moneda.symbol || null,
  })).filter((moneda: MonedaOc) => moneda.codigo);
}

function getFilenameFromContentDisposition(value?: string): string | null {
  if (!value) return null;

  const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) return decodeURIComponent(utf8Match[1].replace(/"/g, ""));

  const filenameMatch = value.match(/filename="?([^";]+)"?/i);
  return filenameMatch?.[1] || null;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 0);
}

export async function downloadOcEmitidaPdf(id: number | string, fallbackFilename?: string) {
  const response = await api.get(`/oc-emitidas/${id}/pdf`, {
    responseType: "blob",
  });
  const filename =
    response.headers["x-suggested-filename"] ||
    getFilenameFromContentDisposition(response.headers["content-disposition"]) ||
    fallbackFilename ||
    `oc-emitida-${id}.pdf`;

  triggerBlobDownload(response.data, filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`);
}

export async function uploadOcEmitidaDocumentos(
  id: number | string,
  files: { factura?: File | null; comprobante_pago?: File | null; documentos_adicionales?: File[] },
) {
  const formData = new FormData();
  if (files.factura) formData.append("factura", files.factura);
  if (files.comprobante_pago) formData.append("comprobante_pago", files.comprobante_pago);
  files.documentos_adicionales?.forEach((file) => {
    formData.append("documentos_adicionales[]", file);
  });

  const response = await api.post(`/oc-emitidas/${id}/documentos`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function deleteOcEmitidaDocumento(id: number | string, tipo: string) {
  const response = await api.delete(`/oc-emitidas/${id}/documentos/${tipo}`);
  return response.data;
}

export async function deleteOcEmitidaDocumentoAdicional(id: number | string, documentoId: number | string) {
  const response = await api.delete(`/oc-emitidas/${id}/documentos-adicionales/${documentoId}`);
  return response.data;
}

export function getOcEmitidaPdfUrl(id: number | string) {
  return `${api.defaults.baseURL}/oc-emitidas/${id}/pdf`;
}
