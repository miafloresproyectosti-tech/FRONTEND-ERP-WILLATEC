import api from "./api";

export interface CapacitacionProceso {
  key: string;
  label: string;
  modulo: string;
}

export interface CapacitacionVideo {
  id: number;
  titulo: string;
  descripcion: string;
  modulo: string;
  proceso_key: string;
  proceso?: CapacitacionProceso | null;
  activo: boolean;
  video_mime?: string | null;
  video_size?: number | null;
  video_name?: string | null;
  updated_at?: string | null;
  created_by?: number | null;
  created_by_user?: { id: number; name?: string; nombres?: string; apellidos?: string } | null;
}

export interface CapacitacionVideoPayload {
  titulo: string;
  descripcion: string;
  modulo: string;
  proceso_key: string;
  activo: boolean;
  video?: File | null;
}

// Mantener cada petición por debajo de configuraciones comunes de cPanel (upload_max_filesize=2M).
const CHUNK_SIZE = 1 * 1024 * 1024;

export interface CapacitacionListParams {
  search?: string;
  modulo?: string;
  proceso?: string;
  page?: number;
  per_page?: number;
}

export const capacitacionProcessLabels: Record<string, string> = {
  "capacitacion.consultar": "Consultar capacitación",
  "clientes.consultar": "Consultar clientes",
  "clientes.crear": "Crear clientes",
  "clientes.editar": "Editar clientes",
  "cotizaciones.consultar": "Consultar cotizaciones",
  "cotizaciones.crear": "Crear cotizaciones",
  "cotizaciones.aprobar": "Aprobar cotizaciones",
  "cotizaciones.exportar": "Exportar cotizaciones",
  "productos.consultar": "Consultar productos",
  "productos.crear": "Crear productos",
  "inventario.entrada": "Registrar entrada de inventario",
  "inventario.salida": "Registrar salida de inventario",
  "ordenes_compra.consultar": "Consultar órdenes de compra",
  "ordenes_compra.crear": "Registrar órdenes de compra",
  "licitaciones.consultar": "Consultar oportunidades",
  "licitaciones.crear": "Registrar oportunidades",
};

const unwrap = <T>(value: unknown): T => {
  if (value && typeof value === "object" && "data" in value) {
    return (value as { data: T }).data;
  }
  return value as T;
};

export const capacitacionService = {
  async list(params: CapacitacionListParams = {}) {
    const response = await api.get("/capacitacion/videos", { params });
    return unwrap<CapacitacionVideo[] | { data: CapacitacionVideo[]; last_page?: number }>(response.data);
  },

  async processes() {
    const response = await api.get("/capacitacion/procesos");
    return unwrap<CapacitacionProceso[]>(response.data);
  },

  async processVideos(processKey: string) {
    const response = await api.get(`/capacitacion/procesos/${encodeURIComponent(processKey)}/videos`);
    return unwrap<CapacitacionVideo[]>(response.data);
  },

  async save(id: number | null, payload: CapacitacionVideoPayload, onUploadProgress?: (percent: number) => void) {
    const formData = new FormData();
    formData.append("titulo", payload.titulo);
    formData.append("descripcion", payload.descripcion);
    formData.append("modulo", payload.modulo);
    formData.append("proceso_key", payload.proceso_key);
    formData.append("activo", payload.activo ? "1" : "0");
    const videoName = payload.video?.name || "";
    let uploadedPath = "";
    if (payload.video && payload.video.size > CHUNK_SIZE) {
      const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const totalChunks = Math.ceil(payload.video.size / CHUNK_SIZE);
      for (let index = 0; index < totalChunks; index += 1) {
        const chunk = payload.video.slice(index * CHUNK_SIZE, Math.min(payload.video.size, (index + 1) * CHUNK_SIZE));
        const chunkData = new FormData();
        chunkData.append("upload_id", uploadId);
        chunkData.append("chunk_index", String(index));
        chunkData.append("total_chunks", String(totalChunks));
        chunkData.append("file_name", payload.video.name);
        if (id) chunkData.append("video_id", String(id));
        chunkData.append("chunk", chunk, payload.video.name);
        const response = await api.post("/capacitacion/videos/upload-chunk", chunkData, {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (event) => {
            if (event.total) onUploadProgress?.(Math.round(((index + event.loaded / event.total) / totalChunks) * 90));
          },
        });
        if (response.data?.complete) uploadedPath = response.data.uploaded_path;
      }
      if (!uploadedPath) throw new Error("No se pudo ensamblar el video.");
      onUploadProgress?.(95);
    } else if (payload.video) {
      formData.append("video", payload.video);
    }

    // La ruta ensamblada se envía como JSON para que Laravel la reciba siempre;
    // algunos servidores descartan campos adicionales en multipart después de subir chunks.
    if (id && payload.video && !uploadedPath) {
      // Laravel necesita recibir el reemplazo como POST con method spoofing
      // para interpretar correctamente multipart/form-data en todos los entornos.
      formData.append("_method", "PATCH");
    }

    const response = uploadedPath
      ? id
        ? await api.patch(`/capacitacion/videos/${id}`, {
            titulo: payload.titulo,
            descripcion: payload.descripcion,
            modulo: payload.modulo,
            proceso_key: payload.proceso_key,
            activo: payload.activo,
            uploaded_path: uploadedPath,
            video_name: videoName,
          })
        : await api.post("/capacitacion/videos", {
            titulo: payload.titulo,
            descripcion: payload.descripcion,
            modulo: payload.modulo,
            proceso_key: payload.proceso_key,
            activo: payload.activo,
            uploaded_path: uploadedPath,
            video_name: videoName,
          })
      : id
        ? await api.post(`/capacitacion/videos/${id}`, formData, {
            headers: { "Content-Type": "multipart/form-data" },
            onUploadProgress: (event) => {
              if (event.total) onUploadProgress?.(Math.round((event.loaded * 100) / event.total));
            },
          })
        : await api.post("/capacitacion/videos", formData, {
            headers: { "Content-Type": "multipart/form-data" },
            onUploadProgress: (event) => {
              if (event.total) onUploadProgress?.(Math.round((event.loaded * 100) / event.total));
            },
          });

    onUploadProgress?.(100);
    return unwrap<CapacitacionVideo>(response.data);
  },

  async remove(id: number) {
    await api.delete(`/capacitacion/videos/${id}`);
  },

  streamUrl(id: number) {
    return `${api.defaults.baseURL}/capacitacion/videos/${id}/stream`;
  },

  async streamBlob(id: number, preferredMime?: string | null) {
    // Usamos fetch nativo para evitar que Axios transforme la respuesta parcial
    // del reproductor en un Blob que Chrome no pueda indexar correctamente.
    const token = localStorage.getItem("token");
    const baseUrl = String(api.defaults.baseURL || "").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/capacitacion/videos/${id}/stream?full=1`, {
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "*/*",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) throw new Error(`No se pudo cargar el video (${response.status}).`);
    // Construimos el Blob desde el buffer completo para evitar que el MIME
    // devuelto por el servidor o por el navegador afecte la decodificacion.
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const isWebm = bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    // MP4 puede incluir una caja `free` o `wide` antes de `ftyp`, por lo que
    // no siempre aparece exactamente en el byte 4.
    const hasAscii = (value: string) => {
      const signature = Array.from(value).map((char) => char.charCodeAt(0));
      const limit = Math.min(bytes.length, 128) - signature.length;
      for (let offset = 0; offset <= limit; offset += 1) {
        if (signature.every((byte, index) => bytes[offset + index] === byte)) return true;
      }
      return false;
    };
    const isMp4 = hasAscii("ftyp");
    const detectedType = isWebm ? "video/webm" : isMp4 ? "video/mp4" : "";
    const normalizeVideoMime = (value?: string | null) => {
      const normalized = value?.split(";")[0].trim().toLowerCase();
      return normalized === "video/webm" || normalized === "video/mp4" ? normalized : "";
    };
    const responseType = normalizeVideoMime(response.headers.get("content-type"));
    const storedType = normalizeVideoMime(preferredMime);
    const resolvedType = normalizeVideoMime(detectedType) || responseType || storedType;
    if (!resolvedType) throw new Error("El servidor no devolvio un formato de video compatible.");
    const blob = new Blob([buffer], { type: resolvedType });
    if (!blob.size) throw new Error("El video llego vacio.");
    return { url: URL.createObjectURL(blob), mime: resolvedType };
  },
};
