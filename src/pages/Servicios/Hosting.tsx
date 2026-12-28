import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  XCircle,
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Upload,
  RefreshCw,
  Link2,
  ExternalLink,
} from "lucide-react";

import {
  confirmHostingsImport,
  createHosting,
  deleteHostingDocumento,
  deleteHosting,
  getAllHostings,
  previewHostingsImport,
  renovarHosting,
  updateHosting,
  uploadHostingDocumentos,
  linkHostingCotizacion,
  unlinkHostingCotizacion,
  type HostingAlertaEnviadaApi,
  type HostingApi,
  type HostingCotizacionApi,
  type HostingDocumentoApi,
  type HostingImportPreview,
  type HostingImportRow,
  type HostingPayload,
} from "../../services/hosting.service";
import { Recordatorios } from "./Recordatorios";
import { exportarCotizacionPdf, getCotizacionesPaginated, type Cotizacion } from "../../services/cotizacion.service";
import {
  getActiveClientesSearchCached,
  type Cliente,
} from "../../services/cliente.service";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { exportExcelFile } from "../../utils/exportExcel";

interface Hosting {
  id: number;
  cliente_id?: number | null;
  empresa: string;
  ruc: string;
  dominio: string;
  plan: string;
  precioSinIgv: number | null;
  monedaId: number | null;
  monedaCodigo: string;
  monedaSimbolo: string;
  suscripcion: "ANUAL" | "MENSUAL";
  fechaInicio: string;
  fechaRenovacion: string;
  renovacionProgramada: boolean;
  renovacionModo: "ANUAL" | "MENSUAL" | null;
  renovacionMeses: number | null;
  renovacionProgramadaPara: string | null;
  contacto: string;
  cliente: string;
  correoHosting: string;
  documentos: HostingDocumentoApi[];
  cotizaciones: HostingCotizacionApi[];
  estado: "VIGENTE" | "POR VENCER" | "VENCIDO";
  recordatorios: boolean;
  alertasCount: number;
  ultimaAlerta: string | null;
  alertas: {
    id: number;
    diasAntes: number;
    correoDestino: string;
    correoCopia: string;
    sentAt: string | null;
  }[];
}

export default function Hosting() {
  const [hostings, setHostings] = useState<Hosting[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loadingHostings, setLoadingHostings] = useState(false);
  const [savingHosting, setSavingHosting] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [documentModal, setDocumentModal] = useState<Hosting | null>(null);
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [deletingDocumentId, setDeletingDocumentId] = useState<number | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [confirmingImport, setConfirmingImport] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<HostingImportRow[]>([]);
  const [importPreview, setImportPreview] = useState<HostingImportPreview | null>(null);

  const [search, setSearch] = useState("");
  const [filterSus, setFilterSus] = useState("TODOS");
  const [filterEstado, setFilterEstado] = useState("TODOS");

  const [openModal, setOpenModal] = useState(false);
  const [viewModal, setViewModal] = useState<Hosting | null>(null);
  const [renewModal, setRenewModal] = useState<Hosting | null>(null);
  const [renewMode, setRenewMode] = useState<"ANUAL" | "MENSUAL">("ANUAL");
  const [renewMonths, setRenewMonths] = useState("1");
  const [renewing, setRenewing] = useState(false);
  const [cotizacionNumero, setCotizacionNumero] = useState("");
  const [linkingCotizacion, setLinkingCotizacion] = useState(false);
  const [unlinkingCotizacionId, setUnlinkingCotizacionId] = useState<number | null>(null);
  const [cotizacionSearch, setCotizacionSearch] = useState("");
  const [cotizacionesEncontradas, setCotizacionesEncontradas] = useState<Cotizacion[]>([]);
  const [cotizacionesLoading, setCotizacionesLoading] = useState(false);
  const [showCotizacionDropdown, setShowCotizacionDropdown] = useState(false);
  const [viewingPdfCotizacionId, setViewingPdfCotizacionId] = useState<number | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clientesLoading, setClientesLoading] = useState(false);
  const [clienteSearch, setClienteSearch] = useState("");
  const [showClienteDropdown, setShowClienteDropdown] = useState(false);
  const debouncedClienteSearch = useDebouncedValue(clienteSearch, 300);
  const debouncedCotizacionSearch = useDebouncedValue(cotizacionSearch, 300);

  const [form, setForm] = useState({
    cliente_id: "",
    empresa: "",
    ruc: "",
    dominio: "",
    plan: "",
    precioSinIgv: "",
    monedaId: "1",
    suscripcion: "ANUAL",
    fechaInicio: "",
    fechaRenovacion: "",
    contacto: "",
    cliente: "",
    correoHosting: "",
    cotizacionNumero: "",
  });

  const mapHosting = (hosting: HostingApi): Hosting => ({
    id: hosting.id,
    cliente_id: hosting.cliente_id ?? null,
    empresa: hosting.empresa,
    ruc: hosting.ruc || "",
    dominio: hosting.dominio,
    plan: hosting.plan,
    precioSinIgv: hosting.precio_sin_igv === null || hosting.precio_sin_igv === undefined
      ? null
      : Number(hosting.precio_sin_igv),
    monedaId: hosting.moneda_id ?? null,
    monedaCodigo: hosting.moneda?.codigo || "",
    monedaSimbolo: hosting.moneda?.simbolo || (Number(hosting.moneda_id) === 2 ? "$" : "S/"),
    suscripcion: hosting.suscripcion,
    fechaInicio: hosting.fecha_inicio,
    fechaRenovacion: hosting.fecha_renovacion,
    renovacionProgramada: Boolean(hosting.renovacion_programada),
    renovacionModo: hosting.renovacion_modo || null,
    renovacionMeses: hosting.renovacion_meses ?? null,
    renovacionProgramadaPara: hosting.renovacion_programada_para || null,
    contacto: hosting.contacto || "",
    cliente: hosting.cliente || hosting.cliente_relacionado?.nombre || "",
    correoHosting: hosting.correo_hosting || hosting.cliente_relacionado?.correo || "",
    documentos: hosting.documentos || [],
    cotizaciones: hosting.cotizaciones || [],
    estado: getEstado(hosting.fecha_renovacion),
    alertasCount: Number(hosting.alertas_enviadas_count || 0),
    recordatorios: hosting.recordatorios_activos ?? true,
    ultimaAlerta: hosting.alertas_enviadas_max_sent_at || null,
    alertas: (hosting.alertas_enviadas || []).map((alerta: HostingAlertaEnviadaApi) => ({
      id: alerta.id,
      diasAntes: Number(alerta.dias_antes),
      correoDestino: alerta.correo_destino || "",
      correoCopia: alerta.correo_copia || "",
      sentAt: alerta.sent_at || alerta.created_at || null,
    })),
  });

  const daysInMonth = (year: number, monthIndex: number) =>
    new Date(year, monthIndex + 1, 0).getDate();

  const addMonthsNoOverflow = (date: Date, months: number) => {
    const targetMonthIndex = date.getMonth() + months;
    const targetYear = date.getFullYear() + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const targetDay = Math.min(date.getDate(), daysInMonth(targetYear, normalizedMonth));

    return new Date(targetYear, normalizedMonth, targetDay);
  };

  const calculateFechaRenovacion = (
    fechaInicio: string,
    suscripcion: string
  ) => {
    if (!fechaInicio) return "";

    const [year, month, day] = fechaInicio.split("-").map(Number);
    const fecha = addMonthsNoOverflow(
      new Date(year, month - 1, day),
      suscripcion === "MENSUAL" ? 1 : 12
    );

    fecha.setDate(fecha.getDate() - 1);

    const yyyy = fecha.getFullYear();
    const mm = String(fecha.getMonth() + 1).padStart(2, "0");
    const dd = String(fecha.getDate()).padStart(2, "0");

    return `${yyyy}-${mm}-${dd}`;
  };

  const handleChange = (e: any) => {
    const { name, value } = e.target;

    let newForm = { ...form, [name]: value };

    if (name === "fechaInicio" || name === "suscripcion") {
      newForm.fechaRenovacion = calculateFechaRenovacion(
        name === "fechaInicio" ? value : form.fechaInicio,
        name === "suscripcion" ? value : form.suscripcion
      );
    }

    setForm(newForm);
  };

  useEffect(() => {
    if (!openModal || !showClienteDropdown) return;

    let cancelled = false;

    const fetchClientes = async () => {
      try {
        setClientesLoading(true);
        const data = await getActiveClientesSearchCached(debouncedClienteSearch);

        if (!cancelled) {
          setClientes(data);
        }
      } catch (error) {
        console.error("Error al buscar clientes:", error);
        if (!cancelled) setClientes([]);
      } finally {
        if (!cancelled) setClientesLoading(false);
      }
    };

    void fetchClientes();

    return () => {
      cancelled = true;
    };
  }, [debouncedClienteSearch, openModal, showClienteDropdown]);

  useEffect(() => {
  if (!showCotizacionDropdown) {
    return;
  }

  let cancelled = false;

  const buscarCotizacionesAprobadas = async () => {
    try {
      setCotizacionesLoading(true);

      const response = await getCotizacionesPaginated({
        search: debouncedCotizacionSearch,
        estadoCotizacionId: 4, // aprobada
        page: 1,
        perPage: 10,
      });

      if (!cancelled) {
        setCotizacionesEncontradas(response.data || []);
      }
    } catch (error) {
      console.error("Error al buscar cotizaciones aprobadas:", error);

      if (!cancelled) {
        setCotizacionesEncontradas([]);
      }
    } finally {
      if (!cancelled) {
        setCotizacionesLoading(false);
      }
    }
  };

  void buscarCotizacionesAprobadas();

  return () => {
    cancelled = true;
  };
}, [debouncedCotizacionSearch, showCotizacionDropdown]);

const handleCotizacionSelect = (cotizacion: Cotizacion) => {
  setCotizacionNumero(cotizacion.numero);
  setCotizacionSearch(cotizacion.numero);
  setShowCotizacionDropdown(false);
};

  const handleClienteSelect = (cliente: Cliente) => {
    setForm((currentForm) => ({
      ...currentForm,
      cliente_id: String(cliente.id),
      empresa: cliente.nombre,
      ruc: cliente.ruc || currentForm.ruc,
      cliente: cliente.nombre,
      correoHosting: currentForm.correoHosting || cliente.correo || "",
    }));
    setClienteSearch(cliente.nombre);
    setShowClienteDropdown(false);
  };

  const diasRestantes = (fecha: string) => {
    const hoy = new Date();
    const vencimiento = new Date(fecha);
    return Math.ceil((vencimiento.getTime() - hoy.getTime()) / 86400000);
  };

  const getEstado = (fecha: string): Hosting["estado"] => {
    const dias = diasRestantes(fecha);
    if (dias < 0) return "VENCIDO";
    if (dias <= 30) return "POR VENCER";
    return "VIGENTE";
  };

  const formatDateTime = (value: string | null) => {
    if (!value) return "-";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const parseDateOnly = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  };

  const formatDateOnly = (date: Date | null) => {
    if (!date || Number.isNaN(date.getTime())) return "-";

    return date.toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  const formatPrecioHosting = (hosting: Hosting) => {
    if (hosting.precioSinIgv === null || Number.isNaN(hosting.precioSinIgv)) {
      return "-";
    }

    return `${hosting.monedaSimbolo || ""} ${Number(hosting.precioSinIgv).toLocaleString("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatCotizacionTotal = (cotizacion: HostingCotizacionApi) => {
    const total = cotizacion.total === null || cotizacion.total === undefined
      ? null
      : Number(cotizacion.total);

    if (total === null || Number.isNaN(total)) return "-";

    const symbol = cotizacion.moneda?.simbolo || (Number(cotizacion.moneda_id) === 2 ? "$" : "S/");

    return `${symbol} ${total.toLocaleString("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const alertDaysFor = (suscripcion: Hosting["suscripcion"]) =>
    suscripcion === "ANUAL" ? [90, 60, 30, 15, 3, 2, 1, 0] : [7, 4, 3, 2, 1, 0];

  const alertLegendText = (suscripcion: Hosting["suscripcion"]) =>
    suscripcion === "ANUAL"
      ? "Periodo anual: se enviará faltando 90, 60, 30, 15, 3, 2, 1 día y el mismo día del vencimiento."
      : "Periodo mensual: se enviará faltando 7, 4, 3, 2, 1 día y el mismo día del vencimiento.";

  const getNextAlert = (hosting: Hosting) => {
    if (hosting.renovacionProgramada) {
      return null;
    }

    const vencimiento = parseDateOnly(hosting.fechaRenovacion);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (Number.isNaN(vencimiento.getTime()) || vencimiento < today) {
      return null;
    }

    const sentDays = new Set(hosting.alertas.map((alerta) => alerta.diasAntes));

    for (const daysBefore of alertDaysFor(hosting.suscripcion)) {
      const alertDate = new Date(vencimiento);
      alertDate.setDate(alertDate.getDate() - daysBefore);

      if (alertDate >= today && !sentDays.has(daysBefore)) {
        return {
          date: alertDate,
          daysBefore,
        };
      }
    }

    return null;
  };

  const updateHostingEnLista = (hosting: HostingApi) => {
    const mapped = mapHosting(hosting);

    setHostings((current) =>
      current.map((item) => (item.id === mapped.id ? mapped : item))
    );
    setDocumentModal((current) => (current?.id === mapped.id ? mapped : current));
    setViewModal((current) => (current?.id === mapped.id ? mapped : current));
  };

  const loadHostings = async () => {
    try {
      setLoadingHostings(true);
      const data = await getAllHostings();
      setHostings(data.map(mapHosting));
    } catch (error) {
      console.error("Error al cargar hostings:", error);
      alert("No se pudieron cargar los hostings.");
    } finally {
      setLoadingHostings(false);
    }
  };

  useEffect(() => {
    void loadHostings();
  }, []);

  const handleGuardar = async () => {
    const payload: HostingPayload = {
      cliente_id: form.cliente_id ? Number(form.cliente_id) : null,
      empresa: form.empresa,
      ruc: form.ruc.trim() || null,
      dominio: form.dominio,
      plan: form.plan,
      precio_sin_igv: form.precioSinIgv ? Number(form.precioSinIgv) : null,
      moneda_id: form.precioSinIgv ? Number(form.monedaId || 1) : null,
      suscripcion: form.suscripcion as "ANUAL" | "MENSUAL",
      fecha_inicio: form.fechaInicio,
      contacto: form.contacto.trim() || null,
      cliente: form.cliente.trim() || null,
      correo_hosting: form.correoHosting.trim() || null,
      cotizacion_numero: form.cotizacionNumero.trim() || null,
    };

    try {
      setSavingHosting(true);
      const saved = editingId
        ? await updateHosting(editingId, payload)
        : await createHosting(payload);
      const mapped = mapHosting(saved);

      if (editingId) {
        setHostings((current) =>
          current.map((hosting) =>
            hosting.id === editingId ? mapped : hosting
          )
        );
        setEditingId(null);
      } else {
        setHostings((current) => [mapped, ...current]);
      }

      setOpenModal(false);
      resetForm();
    } catch (error) {
      console.error("Error al guardar hosting:", error);
      alert("No se pudo guardar el hosting. Revisa los datos ingresados.");
    } finally {
      setSavingHosting(false);
    }
  };

  const handleEditar = (hosting: Hosting) => {
    setForm({
      cliente_id: hosting.cliente_id ? String(hosting.cliente_id) : "",
      empresa: hosting.empresa,
      ruc: hosting.ruc,
      dominio: hosting.dominio,
      plan: hosting.plan,
      precioSinIgv: hosting.precioSinIgv === null ? "" : String(hosting.precioSinIgv),
      monedaId: hosting.monedaId ? String(hosting.monedaId) : "1",
      suscripcion: hosting.suscripcion,
      fechaInicio: hosting.fechaInicio,
      fechaRenovacion: hosting.fechaRenovacion,
      contacto: hosting.contacto,
      cliente: hosting.cliente,
      correoHosting: hosting.correoHosting,
      cotizacionNumero: "",
    });
    setClienteSearch(hosting.cliente || hosting.empresa);
    setEditingId(hosting.id);
    setOpenModal(true);
  };

  const handleEliminar = async (id: number) => {
    try {
      await deleteHosting(id);
      setHostings((current) => current.filter(h => h.id !== id));
    } catch (error) {
      console.error("Error al eliminar hosting:", error);
      alert("No se pudo eliminar el hosting.");
    }
  };

  const openRenewModal = (hosting: Hosting) => {
    setRenewModal(hosting);
    setRenewMode("ANUAL");
    setRenewMonths("1");
  };

  const handleRenovar = async () => {
    if (!renewModal) return;

    const meses = renewMode === "MENSUAL" ? Number(renewMonths) : null;
    if (renewMode === "MENSUAL" && (!Number.isFinite(meses) || Number(meses) <= 0)) {
      alert("Ingresa una cantidad de meses valida.");
      return;
    }

    try {
      setRenewing(true);
      const result = await renovarHosting(renewModal.id, {
        modo: renewMode,
        meses: renewMode === "MENSUAL" ? Number(meses) : null,
      });

      updateHostingEnLista(result.hosting);
      setRenewModal(null);
      alert(result.message || "Renovacion procesada correctamente.");
    } catch (error) {
      console.error("Error al renovar hosting:", error);
      alert("No se pudo renovar el hosting.");
    } finally {
      setRenewing(false);
    }
  };

  const handleUploadDocumentos = async (files: FileList | null) => {
    if (!documentModal || !files || files.length === 0) return;

    const pdfs = Array.from(files).filter((file) => file.type === "application/pdf");
    if (pdfs.length !== files.length) {
      alert("Solo se permiten archivos PDF.");
      return;
    }

    try {
      setUploadingDocuments(true);
      const updated = await uploadHostingDocumentos(documentModal.id, pdfs);
      updateHostingEnLista(updated);
    } catch (error) {
      console.error("Error al subir documentos:", error);
      alert("No se pudieron subir los documentos.");
    } finally {
      setUploadingDocuments(false);
    }
  };

  const handleDeleteDocumento = async (documentoId: number) => {
    if (!documentModal) return;
    if (!confirm("¿Eliminar este documento?")) return;

    try {
      setDeletingDocumentId(documentoId);
      const updated = await deleteHostingDocumento(documentModal.id, documentoId);
      updateHostingEnLista(updated);
    } catch (error) {
      console.error("Error al eliminar documento:", error);
      alert("No se pudo eliminar el documento.");
    } finally {
      setDeletingDocumentId(null);
    }
  };

  const handleLinkCotizacion = async () => {
    if (!viewModal || !cotizacionNumero.trim()) return;

    try {
      setLinkingCotizacion(true);
      const updated = await linkHostingCotizacion(viewModal.id, cotizacionNumero.trim());
      updateHostingEnLista(updated);
      setCotizacionNumero("");
      setCotizacionSearch("");
      setCotizacionesEncontradas([]);
      setShowCotizacionDropdown(false);
    } catch (error) {
      console.error("Error al enlazar cotizacion:", error);
      alert("No se pudo enlazar la cotización. Verifica que el número exista.");
    } finally {
      setLinkingCotizacion(false);
    }
  };

  const handleUnlinkCotizacion = async (cotizacionId: number) => {
    if (!viewModal || unlinkingCotizacionId) return;

    try {
      setUnlinkingCotizacionId(cotizacionId);
      const updated = await unlinkHostingCotizacion(viewModal.id, cotizacionId);
      updateHostingEnLista(updated);
    } catch (error) {
      console.error("Error al desenlazar cotizacion:", error);
      alert("No se pudo desenlazar la cotización.");
    } finally {
      setUnlinkingCotizacionId(null);
    }
  };

  const handleViewCotizacionPdf = async (cotizacion: HostingCotizacionApi) => {
    try {
      setViewingPdfCotizacionId(cotizacion.id);
      const { blob } = await exportarCotizacionPdf(cotizacion.id);
      const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      console.error("Error al abrir PDF de cotizacion:", error);
      alert("No se pudo abrir el PDF de la cotización.");
    } finally {
      setViewingPdfCotizacionId(null);
    }
  };

  const resetForm = () => {
    setForm({
      cliente_id: "",
      empresa: "",
      ruc: "",
      dominio: "",
      plan: "",
      precioSinIgv: "",
      monedaId: "1",
      suscripcion: "ANUAL",
      fechaInicio: "",
      fechaRenovacion: "",
      contacto: "",
      cliente: "",
      correoHosting: "",
      cotizacionNumero: "",
    });
    setClienteSearch("");
    setShowClienteDropdown(false);
  };

  const normalizeHeader = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const headerMap: Record<string, keyof HostingImportRow> = {
    cliente_id: "cliente_id",
    id_cliente: "cliente_id",
    empresa: "empresa",
    nombre_empresa: "empresa",
    nombre_de_empresa: "empresa",
    ruc: "ruc",
    dominio: "dominio",
    domain: "dominio",
    plan: "plan",
    suscripcion: "suscripcion",
    tipo_suscripcion: "suscripcion",
    fecha_inicio: "fecha_inicio",
    inicio: "fecha_inicio",
    contacto: "contacto",
    cliente: "cliente",
    correo_hosting: "correo_hosting",
    correo_para_hosting: "correo_hosting",
    correo: "correo_hosting",
  };

  const formatExcelDate = (value: unknown): string => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString().slice(0, 10);
    }

    if (typeof value === "number") {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      excelEpoch.setUTCDate(excelEpoch.getUTCDate() + Math.floor(value));
      return excelEpoch.toISOString().slice(0, 10);
    }

    return String(value ?? "").trim();
  };

  const cellToText = (value: unknown): string => {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return formatExcelDate(value);
    if (typeof value === "object") {
      const maybeRichText = value as { text?: string; result?: unknown; hyperlink?: string; richText?: { text: string }[] };
      if (maybeRichText.text) return maybeRichText.text;
      if (maybeRichText.result !== undefined) return String(maybeRichText.result);
      if (maybeRichText.richText) return maybeRichText.richText.map((part) => part.text).join("");
      if (maybeRichText.hyperlink) return maybeRichText.hyperlink;
    }

    return String(value).trim();
  };

  const parseHostingsExcel = async (file: File): Promise<HostingImportRow[]> => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const buffer = await file.arrayBuffer();
    await workbook.xlsx.load(buffer);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("El archivo no tiene hojas para importar.");
    }

    let headerRowNumber = 0;
    const columns: Array<keyof HostingImportRow | null> = [];
    const requiredColumns: Array<keyof HostingImportRow> = [
      "empresa",
      "dominio",
      "plan",
      "suscripcion",
      "fecha_inicio",
    ];

    const maxHeaderSearchRows = Math.min(10, worksheet.rowCount);

    for (let rowNumber = 1; rowNumber <= maxHeaderSearchRows; rowNumber += 1) {
      const candidateColumns: Array<keyof HostingImportRow | null> = [];
      const row = worksheet.getRow(rowNumber);

      row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
        const normalized = normalizeHeader(cellToText(cell.value));
        candidateColumns[columnNumber] = headerMap[normalized] ?? null;
      });

      const matchedRequired = requiredColumns.filter((column) => candidateColumns.includes(column));

      if (matchedRequired.length >= 4) {
        headerRowNumber = rowNumber;
        candidateColumns.forEach((column, index) => {
          columns[index] = column;
        });
        break;
      }
    }

    if (headerRowNumber === 0) {
      throw new Error(
        `No se encontró una fila de encabezados válida. Usa columnas: ${requiredColumns.join(", ")}.`
      );
    }

    const missing = requiredColumns.filter((column) => !columns.includes(column));

    if (missing.length > 0) {
      throw new Error(`Faltan columnas obligatorias: ${missing.join(", ")}.`);
    }

    const rows: HostingImportRow[] = [];

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRowNumber) return;

      const item: HostingImportRow = {};
      let hasValue = false;

      columns.forEach((key, columnNumber) => {
        if (!key) return;
        const rawValue = row.getCell(columnNumber).value;
        const value = key === "fecha_inicio" ? formatExcelDate(rawValue) : cellToText(rawValue);

        if (String(value).trim() !== "") {
          hasValue = true;
        }

        (item as Record<string, string>)[key] = value;
      });

      if (hasValue) rows.push(item);
    });

    if (rows.length === 0) {
      throw new Error("No se encontraron filas con datos para importar.");
    }

    return rows;
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      alert("Sube un archivo Excel en formato .xlsx.");
      return;
    }

    try {
      setImportingExcel(true);
      setImportFileName(file.name);
      const rows = await parseHostingsExcel(file);
      const preview = await previewHostingsImport(rows);
      setImportRows(rows);
      setImportPreview(preview);
    } catch (error) {
      console.error("Error al previsualizar importacion de hosting:", error);
      alert(error instanceof Error ? error.message : "No se pudo leer o validar el archivo Excel.");
      setImportRows([]);
      setImportPreview(null);
    } finally {
      setImportingExcel(false);
    }
  };

  const resetImport = () => {
    setImportFileName("");
    setImportRows([]);
    setImportPreview(null);
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.summary.invalid > 0) return;

    try {
      setConfirmingImport(true);
      await confirmHostingsImport(importPreview.rows.filter((row) => row.valid).map((row) => row.data));
      await loadHostings();
      setImportModalOpen(false);
      resetImport();
      alert("Hostings importados correctamente.");
    } catch (error) {
      console.error("Error al importar hostings:", error);
      alert("No se pudo confirmar la importación. Revisa la previsualización.");
    } finally {
      setConfirmingImport(false);
    }
  };

  const exportToExcel = async () => {
    const data = filtrados.length > 0 ? filtrados : hostings;

    try {
      setExportingExcel(true);
      await exportExcelFile({
        filename: `hosting_${new Date().toISOString().split("T")[0]}.xlsx`,
        title: "HOSTING",
        columns: [
          { header: "Empresa", key: "empresa", width: 34 },
          { header: "RUC", key: "ruc", width: 16 },
          { header: "Dominio", key: "dominio", width: 28 },
          { header: "Plan", key: "plan", width: 28 },
          { header: "Precio sin IGV", key: "precioSinIgv", width: 18 },
          { header: "Moneda", key: "moneda", width: 12 },
          { header: "Suscripcion", key: "suscripcion", width: 16 },
          { header: "Fecha inicio", key: "fechaInicio", width: 16 },
          { header: "Fecha renovacion", key: "fechaRenovacion", width: 18 },
          { header: "Contacto", key: "contacto", width: 24 },
          { header: "Cliente", key: "cliente", width: 30 },
          { header: "Correo hosting", key: "correoHosting", width: 32 },
          { header: "Estado", key: "estado", width: 16 },
        ],
        rows: data.map((hosting) => ({
          empresa: hosting.empresa,
          ruc: hosting.ruc,
          dominio: hosting.dominio,
          plan: hosting.plan,
          precioSinIgv: hosting.precioSinIgv ?? "",
          moneda: hosting.monedaCodigo || hosting.monedaSimbolo || "",
          suscripcion: hosting.suscripcion,
          fechaInicio: hosting.fechaInicio,
          fechaRenovacion: hosting.fechaRenovacion,
          contacto: hosting.contacto,
          cliente: hosting.cliente,
          correoHosting: hosting.correoHosting,
          estado: hosting.estado,
        })),
      });
    } catch (error) {
      console.error("Error al exportar hosting:", error);
      alert("No se pudo descargar el Excel de hosting.");
    } finally {
      setExportingExcel(false);
    }
  };

  const confirmDelete = (id: number) => {
    if (confirm("¿Estás seguro de eliminar este hosting?")) {
      void handleEliminar(id);
    }
  };

  const filtrados = hostings.filter((h) => {
    const matchSearch =
      `${h.empresa} ${h.dominio} ${h.ruc} ${h.cliente} ${h.correoHosting}`.toLowerCase().includes(search.toLowerCase());

    return (
      matchSearch &&
      (filterSus === "TODOS" || h.suscripcion === filterSus) &&
      (filterEstado === "TODOS" || h.estado === filterEstado)
    );
  });

  return (
    <div className="erp-module-view erp-module-hosting space-y-4">

      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hosting</h1>
          <p className="text-sm text-gray-500">Control de dominios, planes y renovaciones</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setImportModalOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-100"
          >
            <Upload size={16} /> Importar Excel
          </button>
          <button
            onClick={() => void exportToExcel()}
            disabled={exportingExcel}
            className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100"
          >
            <Download size={16} /> {exportingExcel ? "Descargando..." : "Excel"}
          </button>
          <button
            onClick={() => {
              resetForm();
              setEditingId(null);
              setOpenModal(true);
            }}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus size={16} /> Nuevo Hosting
          </button>
        </div>
      </div>

      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Importar hosting desde Excel</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Usa columnas: empresa, ruc, dominio, plan, suscripcion, correo_hosting, fecha_inicio, contacto y cliente.
                </p>
              </div>
              <button
                onClick={() => {
                  setImportModalOpen(false);
                  resetImport();
                }}
                className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-100"
                type="button"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/60 px-6 py-8 text-center transition hover:bg-blue-50">
                <Upload className="mb-3 text-blue-600" size={28} />
                <span className="font-semibold text-blue-800">
                  {importFileName || "Seleccionar archivo .xlsx"}
                </span>
                <span className="mt-1 text-sm text-blue-600">
                  El sistema validará el archivo antes de guardar.
                </span>
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(event) => void handleImportFile(event.target.files?.[0] ?? null)}
                  disabled={importingExcel || confirmingImport}
                />
              </label>

              {importingExcel && (
                <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
                  Leyendo y validando archivo...
                </div>
              )}

              {importPreview && (
                <>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <p className="text-xs font-semibold uppercase text-gray-500">Filas</p>
                      <p className="mt-1 text-2xl font-bold text-gray-900">{importPreview.summary.total}</p>
                    </div>
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                      <p className="text-xs font-semibold uppercase text-emerald-700">Válidas</p>
                      <p className="mt-1 text-2xl font-bold text-emerald-800">{importPreview.summary.valid}</p>
                    </div>
                    <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                      <p className="text-xs font-semibold uppercase text-red-700">Errores</p>
                      <p className="mt-1 text-2xl font-bold text-red-800">{importPreview.summary.invalid}</p>
                    </div>
                    <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                      <p className="text-xs font-semibold uppercase text-amber-700">Advertencias</p>
                      <p className="mt-1 text-2xl font-bold text-amber-800">{importPreview.summary.warnings}</p>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-gray-200">
                    <div className="max-h-[360px] overflow-auto">
                      <table className="min-w-[1080px] w-full text-sm">
                        <thead className="sticky top-0 bg-gray-100">
                          <tr>
                            <th className="p-3 text-left font-semibold">Fila</th>
                            <th className="p-3 text-left font-semibold">Empresa</th>
                            <th className="p-3 text-left font-semibold">RUC</th>
                            <th className="p-3 text-left font-semibold">Dominio</th>
                            <th className="p-3 text-left font-semibold">Plan</th>
                            <th className="p-3 text-left font-semibold">Suscripción</th>
                            <th className="p-3 text-left font-semibold">Inicio</th>
                            <th className="p-3 text-left font-semibold">Renovación</th>
                            <th className="p-3 text-left font-semibold">Estado</th>
                            <th className="p-3 text-left font-semibold">Observaciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importPreview.rows.map((row) => (
                            <tr key={row.row} className="border-t align-top">
                              <td className="p-3 font-semibold">{row.row}</td>
                              <td className="p-3">{row.data.empresa || "-"}</td>
                              <td className="p-3">{row.data.ruc || "-"}</td>
                              <td className="p-3">{row.data.dominio || "-"}</td>
                              <td className="p-3">{row.data.plan || "-"}</td>
                              <td className="p-3">{row.data.suscripcion || "-"}</td>
                              <td className="p-3">{row.data.fecha_inicio || "-"}</td>
                              <td className="p-3">{row.data.fecha_renovacion || "-"}</td>
                              <td className="p-3">
                                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                  row.valid ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                                }`}>
                                  {row.valid ? "Válida" : "Error"}
                                </span>
                              </td>
                              <td className="max-w-[280px] p-3">
                                {row.errors.length > 0 && (
                                  <div className="space-y-1 text-xs text-red-700">
                                    {row.errors.map((error) => (
                                      <p key={error}>• {error}</p>
                                    ))}
                                  </div>
                                )}
                                {row.warnings.length > 0 && (
                                  <div className="mt-1 space-y-1 text-xs text-amber-700">
                                    {row.warnings.map((warning) => (
                                      <p key={warning}>• {warning}</p>
                                    ))}
                                  </div>
                                )}
                                {row.errors.length === 0 && row.warnings.length === 0 && (
                                  <span className="text-xs text-gray-400">Sin observaciones</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-gray-100 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={resetImport}
                disabled={importingExcel || confirmingImport || !importPreview}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={!importPreview || importPreview.summary.invalid > 0 || confirmingImport || importingExcel || importRows.length === 0}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {confirmingImport ? "Importando..." : "Confirmar importación"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DASHBOARD */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

        <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-red-800 shadow-sm">
          <div className="flex justify-between">
            <XCircle />
            <span>Vencidos</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold">
            {hostings.filter(h => h.estado === "VENCIDO").length}
          </h2>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-amber-800 shadow-sm">
          <div className="flex justify-between">
            <AlertCircle />
            <span>Por vencer</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold">
            {hostings.filter(h => h.estado === "POR VENCER").length}
          </h2>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-800 shadow-sm">
          <div className="flex justify-between">
            <CheckCircle2 />
            <span>Vigentes</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold">
            {hostings.filter(h => h.estado === "VIGENTE").length}
          </h2>
        </div>

      </div>

      {/* FILTERS */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4 md:grid-cols-2 xl:grid-cols-[170px_170px_minmax(260px,1fr)]">

        <select 
          value={filterSus}
          onChange={(e) => setFilterSus(e.target.value)} 
          className="h-11 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option>TODOS</option>
          <option>ANUAL</option>
          <option>MENSUAL</option>
        </select>

        <select 
          value={filterEstado}
          onChange={(e) => setFilterEstado(e.target.value)} 
          className="h-11 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option>TODOS</option>
          <option>VIGENTE</option>
          <option>POR VENCER</option>
          <option>VENCIDO</option>
        </select>

        <div className="flex h-11 w-full items-center gap-2 rounded-xl border border-gray-200 px-3 focus-within:ring-2 focus-within:ring-blue-500 md:col-span-2 xl:col-span-1">
          <Search size={16} />
          <input
            className="w-full outline-none"
            placeholder="Buscar empresa, dominio o RUC..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

      </div>

      {/* TABLE */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
        <table className="min-w-[1540px] w-full text-sm">

          <thead className="bg-gray-100">
            <tr>
              <th className="p-3 text-left font-semibold">Empresa</th>
              <th className="p-3 text-left font-semibold">RUC</th>
              <th className="p-3 text-left font-semibold">Dominio</th>
              <th className="p-3 text-left font-semibold">Plan</th>
              <th className="p-3 text-left font-semibold">Precio</th>
              <th className="p-3 text-left font-semibold">Suscripción</th>
              <th className="p-3 text-left font-semibold">Correo hosting</th>
              <th className="p-3 text-left font-semibold">F. Inicio</th>
              <th className="p-3 text-left font-semibold">F. Renovación</th>
              <th className="p-3 text-left font-semibold">Estado</th>
              <th className="p-3 text-left font-semibold">Cotizaciones</th>
              <th className="p-3 text-left font-semibold">Alertas</th>
              <th className="sticky right-0 z-10 bg-gray-100 p-3 text-left font-semibold shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]">Acciones</th>
            </tr>
          </thead>

          <tbody>
            {loadingHostings ? (
              <tr>
                <td colSpan={13} className="p-8 text-center text-gray-500">
                  Cargando hostings...
                </td>
              </tr>
            ) : filtrados.length === 0 ? (
              <tr>
                <td colSpan={13} className="p-8 text-center text-gray-500">
                  No hay hostings que mostrar
                </td>
              </tr>
            ) : (
              filtrados.map((h) => {
                const nextAlert = getNextAlert(h);

                return (
                <tr key={h.id} className="border-t hover:bg-gray-50 transition-colors">
                  <td className="p-3 font-medium">{h.empresa}</td>
                  <td className="p-3">{h.ruc}</td>
                  <td className="p-3 font-medium text-blue-600">{h.dominio}</td>
                  <td className="p-3">{h.plan}</td>
                  <td className="p-3 font-semibold text-gray-700">{formatPrecioHosting(h)}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 text-xs rounded-full font-medium ${
                      h.suscripcion === 'ANUAL' 
                        ? 'bg-blue-100 text-blue-800' 
                        : 'bg-purple-100 text-purple-800'
                    }`}>
                      {h.suscripcion}
                    </span>
                  </td>
                  <td className="p-3 text-gray-600">{h.correoHosting || "-"}</td>
                  <td className="p-3 text-gray-600">{h.fechaInicio}</td>
                  <td className="p-3 text-gray-600">{h.fechaRenovacion}</td>

                  <td className="p-3">
                    <div className="space-y-1 max-w-[100px]">
                      <span className={`px-2 py-1 text-xs rounded block w-full text-center font-medium ${
                        h.estado === 'VIGENTE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                        h.estado === 'POR VENCER' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                        'bg-red-50 text-red-700 border border-red-100'
                      }`}>
                        {h.estado}
                      </span>
                      <span className={`text-xs font-bold text-center block ${
                        h.estado === 'VENCIDO' ? 'text-red-600' :
                        h.estado === 'POR VENCER' ? 'text-yellow-600' :
                        'text-green-600'
                      }`}>
                        {diasRestantes(h.fechaRenovacion) >= 0 
                          ? `${diasRestantes(h.fechaRenovacion)} días` 
                          : 'Vencido'
                        }
                      </span>
                      {h.renovacionProgramada && (
                        <span className="block rounded bg-emerald-50 px-1.5 py-1 text-center text-[10px] font-semibold text-emerald-700">
                          Renovación programada
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="p-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                      h.cotizaciones.length > 0
                        ? "bg-indigo-50 text-indigo-700 border border-indigo-100"
                        : "bg-gray-50 text-gray-500 border border-gray-100"
                    }`}>
                      {h.cotizaciones.length} enlazada{h.cotizaciones.length === 1 ? "" : "s"}
                    </span>
                  </td>

                  <td className="p-3">
                    <div className="min-w-[120px] space-y-1">
                      <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                        h.alertasCount > 0
                          ? "bg-blue-50 text-blue-700 border border-blue-100"
                          : "bg-gray-50 text-gray-500 border border-gray-100"
                      }`}>
                        {h.alertasCount} enviada{h.alertasCount === 1 ? "" : "s"}
                      </span>
                      <p className="text-xs text-gray-500">
                        Ultima: {formatDateTime(h.ultimaAlerta)}
                      </p>
                      <p className={`text-xs font-medium ${h.renovacionProgramada ? "text-emerald-700" : "text-blue-700"}`}>
                        {h.renovacionProgramada
                          ? "Avisos pausados por renovación"
                          : `Proxima: ${nextAlert ? formatDateOnly(nextAlert.date) : "Sin pendiente"}`}
                      </p>
                    </div>
                  </td>

                  <td className="sticky right-0 z-10 bg-white p-3 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]">
                    <div className="flex gap-1 whitespace-nowrap">
                    <button
                      onClick={() => {
                        setCotizacionNumero("");
                        setCotizacionSearch("");
                        setCotizacionesEncontradas([]);
                        setShowCotizacionDropdown(false);
                        setViewModal(h);
                      }}
                      className="bg-gray-100 p-2 rounded hover:bg-gray-200 transition-colors"
                      title="Ver detalle"
                    >
                      <Eye size={14} />
                    </button>

                    <button 
                      onClick={() => handleEditar(h)}
                      className="rounded-lg bg-blue-50 p-2 text-blue-700 transition-colors hover:bg-blue-100"
                      title="Editar"
                    >
                      <Pencil size={14} />
                    </button>

                    <button 
                      onClick={() => confirmDelete(h.id)}
                      className="rounded-lg bg-red-50 p-2 text-red-700 transition-colors hover:bg-red-100"
                      title="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>

                    <button
                      onClick={() => setDocumentModal(h)}
                      className="relative rounded-lg bg-violet-50 p-2 text-violet-700 transition-colors hover:bg-violet-100"
                      title="Subir o ver PDFs referenciales"
                    >
                      <Upload size={14} />
                      {h.documentos.length > 0 && (
                        <span className="absolute -right-1 -top-1 rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {h.documentos.length}
                        </span>
                      )}
                    </button>
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>

        </table>
        </div>
      </div>

      {/* MODAL NUEVO/EDITAR HOSTING */}
      {openModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">

            <div className="border-b border-gray-100 px-6 py-5">
              <h2 className="text-xl font-bold text-gray-900">
                {editingId ? 'Editar Hosting' : 'Nuevo Hosting'}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Registra el servicio, dominio y datos de contacto para futuras renovaciones.
              </p>
            </div>

            <div className="space-y-6 overflow-y-auto p-6">

              <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="relative">
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Cliente asociado
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white p-3 focus-within:border-transparent focus-within:ring-2 focus-within:ring-blue-500">
                    <Search size={16} className="text-gray-400" />
                    <input
                      placeholder="Buscar cliente..."
                      className="w-full outline-none"
                      value={clienteSearch || form.cliente || form.empresa}
                      onChange={(event) => {
                        setClienteSearch(event.target.value);
                        setForm((currentForm) => ({
                          ...currentForm,
                          cliente_id: "",
                          cliente: event.target.value,
                          empresa: event.target.value,
                        }));
                        setShowClienteDropdown(true);
                      }}
                      onFocus={() => setShowClienteDropdown(true)}
                    />
                  </div>

                  {showClienteDropdown && (
                    <div className="absolute z-20 mt-2 max-h-56 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                      {clientesLoading ? (
                        <div className="px-4 py-3 text-sm text-gray-500">
                          Buscando clientes...
                        </div>
                      ) : clientes.length > 0 ? (
                        clientes.map((cliente) => (
                          <button
                            key={cliente.id}
                            type="button"
                            onClick={() => handleClienteSelect(cliente)}
                            className="w-full px-4 py-3 text-left text-sm transition hover:bg-blue-50"
                          >
                            <span className="block font-semibold text-gray-800">
                              {cliente.nombre}
                            </span>
                            <span className="block text-xs text-gray-500">
                              RUC {cliente.ruc || "-"} - {cliente.correo || "Sin correo"}
                            </span>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-sm text-gray-500">
                          No se encontraron clientes
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Empresa
                  </label>
                  <input
                    name="empresa"
                    placeholder="Nombre de la empresa"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.empresa}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    RUC
                  </label>
                  <input
                    name="ruc"
                    placeholder="RUC"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.ruc}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Dominio
                  </label>
                  <input
                    name="dominio"
                    placeholder="ejemplo.com"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.dominio}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Plan
                  </label>
                  <input
                    name="plan"
                    placeholder="Descripción del plan"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.plan}
                    onChange={handleChange}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Precio (sin IGV)
                  </label>
                  <div className="grid grid-cols-[110px_1fr] gap-2">
                    <select
                      name="monedaId"
                      className="rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                      value={form.monedaId}
                      onChange={handleChange}
                    >
                      <option value="1">S/</option>
                      <option value="2">$</option>
                    </select>
                    <input
                      name="precioSinIgv"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                      value={form.precioSinIgv}
                      onChange={handleChange}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Dato referencial. No altera renovaciones ni alertas.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Número de cotización asociada
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-gray-300 p-3 focus-within:border-transparent focus-within:ring-2 focus-within:ring-blue-500">
                    <Link2 size={16} className="text-gray-400" />
                    <input
                      name="cotizacionNumero"
                      placeholder="Ej. COT-000123"
                      className="w-full outline-none"
                      value={form.cotizacionNumero}
                      onChange={handleChange}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Opcional. Se busca y enlaza por número de cotización, no por ID.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Contacto
                  </label>
                  <input
                    name="contacto"
                    placeholder="Persona de contacto"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.contacto}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">
                    Correo para hosting
                  </label>
                  <input
                    name="correoHosting"
                    placeholder="hosting@cliente.com"
                    type="email"
                    className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                    value={form.correoHosting}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-gray-700">
                      Suscripción
                    </label>
                    <select
                      name="suscripcion"
                      className="w-full rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                      value={form.suscripcion}
                      onChange={handleChange}
                    >
                      <option value="ANUAL">ANUAL</option>
                      <option value="MENSUAL">MENSUAL</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-semibold text-gray-700">
                      Fecha Inicio
                    </label>
                    <input
                      type="date"
                      name="fechaInicio"
                      className="w-full rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500"
                      value={form.fechaInicio}
                      onChange={handleChange}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-semibold text-gray-700">
                      Fecha Renovación
                    </label>
                    <input
                      type="date"
                      name="fechaRenovacion"
                      value={form.fechaRenovacion}
                      className="w-full cursor-not-allowed rounded-lg border border-blue-100 bg-white p-3 text-gray-600"
                      readOnly
                    />
                  </div>
                </div>
              </div>

            </div>

            <div className="flex justify-end gap-3 px-6 py-4 bg-gray-50 border-t">
              <button 
                onClick={() => {
                  setOpenModal(false);
                  setEditingId(null);
                  resetForm();
                }} 
                className="px-6 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors font-medium"
              >
                Cancelar
              </button>

              <button 
                onClick={handleGuardar} 
                disabled={savingHosting || !form.empresa || !form.dominio || !form.plan || !form.fechaInicio}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium"
              >
                {savingHosting ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* VIEW MODAL */}
      {viewModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">

            <div className="border-b border-gray-100 px-6 py-4">
              <h2 className="text-lg font-semibold">Detalle de Hosting</h2>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
              <Recordatorios key={viewModal.id} recurso="hostings" id={viewModal.id} activo={viewModal.recordatorios}
                onSaved={(recordatorios) => {
                  const update = (item: Hosting) => item.id === viewModal.id ? { ...item, recordatorios } : item;
                  setHostings((items) => items.map(update));
                  setViewModal((current) => current && update(current));
                }}
              />
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50 w-1/3">Empresa</td>
                    <td className="p-3">{viewModal.empresa}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">RUC</td>
                    <td className="p-3">{viewModal.ruc}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Dominio</td>
                    <td className="p-3 font-bold text-blue-600">{viewModal.dominio}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Plan</td>
                    <td className="p-3">{viewModal.plan}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Precio (sin IGV)</td>
                    <td className="p-3 font-semibold text-gray-800">{formatPrecioHosting(viewModal)}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Suscripción</td>
                    <td className="p-3">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        viewModal.suscripcion === 'ANUAL' 
                          ? 'bg-blue-100 text-blue-800' 
                          : 'bg-purple-100 text-purple-800'
                      }`}>
                        {viewModal.suscripcion}
                      </span>
                    </td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Fecha Inicio</td>
                    <td className="p-3">{viewModal.fechaInicio}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Fecha Renovación</td>
                    <td className="p-3 font-bold">{viewModal.fechaRenovacion}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Renovación programada</td>
                    <td className="p-3">
                      {viewModal.renovacionProgramada ? (
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
                          {viewModal.renovacionModo} - {viewModal.renovacionMeses} meses desde {viewModal.renovacionProgramadaPara}
                        </span>
                      ) : (
                        <span className="text-gray-500">Sin programación</span>
                      )}
                    </td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Contacto</td>
                    <td className="p-3">{viewModal.contacto}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Cliente</td>
                    <td className="p-3">{viewModal.cliente}</td>
                  </tr>

                  <tr className="border-b">
                    <td className="p-3 font-semibold bg-gray-50">Correo hosting</td>
                    <td className="p-3">{viewModal.correoHosting || "-"}</td>
                  </tr>

                  <tr>
                    <td className="p-3 font-semibold bg-gray-50">Estado</td>
                    <td className="p-3">
                      <div className="space-y-1">
                        <span className={`px-3 py-1 text-sm rounded block w-full text-center font-semibold ${
                          viewModal.estado === 'VIGENTE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                          viewModal.estado === 'POR VENCER' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                          'bg-red-50 text-red-700 border border-red-100'
                        }`}>
                          {viewModal.estado}
                        </span>
                        <span className={`text-sm font-bold text-center block pt-1 ${
                          viewModal.estado === 'VENCIDO' ? 'text-red-600' :
                          viewModal.estado === 'POR VENCER' ? 'text-yellow-600' :
                          'text-green-600'
                        }`}>
                          {diasRestantes(viewModal.fechaRenovacion) >= 0 
                            ? `${diasRestantes(viewModal.fechaRenovacion)} días restantes` 
                            : 'Vencido'
                          }
                        </span>
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <td className="p-3 font-semibold bg-gray-50">Documentos</td>
                    <td className="p-3">
                      {viewModal.documentos.length > 0 ? (
                        <div className="space-y-2">
                          {viewModal.documentos.map((documento) => (
                            <a
                              key={documento.id}
                              href={documento.url || "#"}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-50"
                            >
                              <FileText size={15} />
                              <span className="truncate">
                                {documento.nombre_original || "Documento PDF"}
                              </span>
                            </a>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-500">Sin documentos</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
              {/* CABECERA + BUSCADOR */}
              <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)] lg:items-start">
                <div className="self-center">
                  <h3 className="font-semibold text-indigo-950">
                    Cotizaciones enlazadas
                  </h3>

                  <p className="mt-1 max-w-md text-xs leading-relaxed text-indigo-700">
                    Historial de cotizaciones que derivaron en venta o renovación de este hosting.
                  </p>
                </div>

                <div className="w-full">
                  <label className="mb-1 block text-xs font-semibold text-gray-600">
                    Buscar cotización aprobada
                  </label>

                  <div className="flex items-start gap-2">
                    {/* BUSCADOR */}
                    <div className="relative min-w-0 flex-1">
                      <div className="flex h-11 items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 focus-within:border-transparent focus-within:ring-2 focus-within:ring-indigo-500">
                        <Search size={16} className="shrink-0 text-gray-400" />

                        <input
                          value={cotizacionSearch}
                          onChange={(event) => {
                            setCotizacionSearch(event.target.value);

                            // Al escribir nuevamente, quitamos la selección anterior.
                            setCotizacionNumero("");

                            setShowCotizacionDropdown(true);
                          }}
                          onFocus={() => setShowCotizacionDropdown(true)}
                          placeholder="Buscar por número, cliente o título..."
                          className="min-w-0 flex-1 bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400"
                        />

                        {cotizacionSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setCotizacionSearch("");
                              setCotizacionNumero("");
                              setCotizacionesEncontradas([]);
                              setShowCotizacionDropdown(true);
                            }}
                            className="shrink-0 rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                            title="Limpiar búsqueda"
                          >
                            <XCircle size={15} />
                          </button>
                        )}
                      </div>

                      {/* COTIZACIÓN SELECCIONADA */}
                      {cotizacionNumero && !showCotizacionDropdown && (
                        <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700">
                          <CheckCircle2 size={14} className="shrink-0" />
                          <span>Cotización seleccionada:</span>
                          <span className="font-semibold">
                            {cotizacionNumero}
                          </span>
                        </div>
                      )}

                      {/* DROPDOWN */}
                      {showCotizacionDropdown && (
                        <div className="absolute right-0 z-40 mt-2 w-full min-w-[520px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl">
                          {cotizacionesLoading ? (
                            <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-gray-500">
                              <RefreshCw size={16} className="animate-spin" />
                              Buscando cotizaciones...
                            </div>
                          ) : cotizacionesEncontradas.length > 0 ? (
                            <div className="max-h-80 overflow-y-auto">
                              {cotizacionesEncontradas.map((cotizacion) => {
                                const total = Number(cotizacion.total ?? 0);

                                const simbolo =
                                  cotizacion.moneda?.simbolo ||
                                  (Number(cotizacion.moneda_id) === 2 ? "$" : "S/");

                                const cliente =
                                  cotizacion.cliente?.nombre ||
                                  cotizacion.cliente_nombre ||
                                  "Cliente no disponible";

                                return (
                                  <button
                                    key={cotizacion.id}
                                    type="button"
                                    onClick={() => handleCotizacionSelect(cotizacion)}
                                    className="block w-full border-b border-gray-100 px-4 py-3 text-left transition last:border-b-0 hover:bg-indigo-50"
                                  >
                                    {/* FILA SUPERIOR */}
                                    <div className="flex items-center justify-between gap-4">
                                      <div className="flex min-w-0 items-center gap-2">
                                        <span className="whitespace-nowrap font-bold text-gray-900">
                                          {cotizacion.numero}
                                        </span>

                                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          Aprobada
                                        </span>
                                      </div>

                                      <span className="shrink-0 font-bold text-gray-900">
                                        {simbolo}{" "}
                                        {total.toLocaleString("es-PE", {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>

                                    {/* CLIENTE + FECHA */}
                                    <div className="mt-1.5 flex items-center justify-between gap-4 text-xs">
                                      <span className="min-w-0 truncate font-medium text-gray-600">
                                        {cliente}
                                      </span>

                                      <span className="shrink-0 text-gray-400">
                                        {cotizacion.fecha || "Sin fecha"}
                                      </span>
                                    </div>

                                    {/* TÍTULO */}
                                    <p
                                      className="mt-1 truncate text-xs text-gray-400"
                                      title={cotizacion.titulo || ""}
                                    >
                                      {cotizacion.titulo || "Sin título"}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="px-4 py-6 text-center">
                              <Search
                                size={22}
                                className="mx-auto mb-2 text-gray-300"
                              />

                              <p className="text-sm font-medium text-gray-600">
                                No se encontraron cotizaciones aprobadas
                              </p>

                              <p className="mt-1 text-xs text-gray-400">
                                Intenta buscar por número, cliente o título.
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* BOTÓN ENLAZAR */}
                    <button
                      type="button"
                      onClick={() => void handleLinkCotizacion()}
                      disabled={linkingCotizacion || !cotizacionNumero.trim()}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                    >
                      {linkingCotizacion ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" />
                          Enlazando...
                        </>
                      ) : (
                        <>
                          <Link2 size={15} />
                          Enlazar
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* COTIZACIONES YA ENLAZADAS */}
              {viewModal.cotizaciones.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-indigo-100 bg-white">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-indigo-50 text-indigo-900">
                      <tr>
                        <th className="p-3 text-left font-semibold">
                          Número
                        </th>

                        <th className="p-3 text-left font-semibold">
                          Fecha
                        </th>

                        <th className="p-3 text-left font-semibold">
                          Cliente
                        </th>

                        <th className="p-3 text-left font-semibold">
                          Total
                        </th>

                        <th className="p-3 text-left font-semibold">
                          Acciones
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {viewModal.cotizaciones.map((cotizacion) => (
                        <tr
                          key={cotizacion.id}
                          className="border-t border-indigo-50"
                        >
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() =>
                                window.open(
                                  `/cotizaciones/${cotizacion.id}/view`,
                                  "_blank",
                                  "noopener,noreferrer"
                                )
                              }
                              className="inline-flex items-center gap-1 font-bold text-blue-700 transition hover:text-blue-900"
                              title={cotizacion.titulo || cotizacion.numero}
                            >
                              {cotizacion.numero}
                              <ExternalLink size={13} />
                            </button>
                          </td>

                          <td className="p-3 text-gray-600">
                            {cotizacion.fecha || "-"}
                          </td>

                          <td className="p-3 text-gray-700">
                            {cotizacion.cliente_nombre || "-"}
                          </td>

                          <td className="p-3 font-semibold text-gray-800">
                            {formatCotizacionTotal(cotizacion)}
                          </td>

                          <td className="p-3">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleViewCotizacionPdf(cotizacion)
                                }
                                disabled={
                                  viewingPdfCotizacionId === cotizacion.id
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60"
                              >
                                <FileText size={14} />

                                {viewingPdfCotizacionId === cotizacion.id
                                  ? "Abriendo..."
                                  : "VER PDF COTIZACIÓN"}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      "¿Desenlazar esta cotización del hosting?"
                                    )
                                  ) {
                                    void handleUnlinkCotizacion(cotizacion.id);
                                  }
                                }}
                                disabled={unlinkingCotizacionId === cotizacion.id}
                                className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                Desenlazar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-indigo-200 bg-white px-4 py-5 text-sm text-gray-500">
                  Todavía no hay cotizaciones enlazadas para este hosting.
                </div>
              )}
            </div>

              {(() => {
                const nextAlert = getNextAlert(viewModal);

                return (
                  <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="font-semibold text-amber-950">Leyenda de alertas automáticas</h3>
                        <p className="mt-1 text-sm leading-relaxed text-amber-800">
                          {alertLegendText(viewModal.suscripcion)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm shadow-sm sm:min-w-[210px]">
                        <p className="text-xs font-semibold uppercase text-amber-700">Próxima alerta</p>
                        {viewModal.renovacionProgramada ? (
                          <>
                            <p className="mt-1 font-bold text-emerald-700">Avisos pausados</p>
                            <p className="text-xs text-emerald-700">
                              No se enviarán correos de vencimiento porque la renovación está programada.
                            </p>
                          </>
                        ) : nextAlert ? (
                          <>
                            <p className="mt-1 font-bold text-amber-950">{formatDateOnly(nextAlert.date)}</p>
                            <p className="text-xs text-amber-700">
                              {nextAlert.daysBefore === 0
                                ? "El mismo día del vencimiento"
                                : `Faltando ${nextAlert.daysBefore} días`}
                            </p>
                          </>
                        ) : (
                          <p className="mt-1 font-semibold text-gray-500">Sin alertas pendientes</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-semibold text-blue-950">Historial de alertas</h3>
                    <p className="text-xs text-blue-700">
                      Registro visual de correos automáticos enviados para este hosting.
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                    {viewModal.alertasCount} envío{viewModal.alertasCount === 1 ? "" : "s"}
                  </span>
                </div>

                {viewModal.alertas.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-blue-100 bg-white">
                    <table className="w-full min-w-[620px] text-sm">
                      <thead className="bg-blue-50 text-blue-900">
                        <tr>
                          <th className="p-3 text-left font-semibold">Fecha envío</th>
                          <th className="p-3 text-left font-semibold">Días antes</th>
                          <th className="p-3 text-left font-semibold">Destino</th>
                          <th className="p-3 text-left font-semibold">Copia</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewModal.alertas.map((alerta) => (
                          <tr key={alerta.id} className="border-t border-blue-50">
                            <td className="p-3 text-gray-700">{formatDateTime(alerta.sentAt)}</td>
                            <td className="p-3">
                              <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">
                                {alerta.diasAntes === 0 ? "Vencimiento" : `${alerta.diasAntes} días`}
                              </span>
                            </td>
                            <td className="p-3 text-gray-600">{alerta.correoDestino || "-"}</td>
                            <td className="p-3 text-gray-600">{alerta.correoCopia || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-blue-200 bg-white px-4 py-5 text-sm text-gray-500">
                    Todavía no hay alertas automáticas enviadas para este hosting.
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 px-6 py-4 bg-gray-50 sm:flex-row sm:justify-end">
              <button
                onClick={() => openRenewModal(viewModal)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-2 font-medium text-white transition-colors hover:bg-emerald-700"
              >
                <RefreshCw size={16} />
                RENOVAR
              </button>
              <button
                onClick={() => setViewModal(null)}
                className="px-6 py-2 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 transition-colors font-medium"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

      {renewModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-gray-100 px-6 py-4">
              <h2 className="text-lg font-semibold">Renovar hosting</h2>
              <p className="mt-1 text-sm text-gray-500">
                {renewModal.empresa} - {renewModal.dominio}
              </p>
            </div>
            <div className="space-y-4 p-6">
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">Modo de suscripción</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["ANUAL", "MENSUAL"] as const).map((mode) => (
                    <button key={mode} type="button" onClick={() => setRenewMode(mode)} className={`rounded-lg border px-4 py-3 text-sm font-bold transition ${renewMode === mode ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{mode}</button>
                  ))}
                </div>
              </div>
              {renewMode === "MENSUAL" && (
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Meses renovados</label>
                  <input type="number" min="1" max="240" value={renewMonths} onChange={(event) => setRenewMonths(event.target.value)} className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-transparent focus:ring-2 focus:ring-emerald-500" />
                </div>
              )}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Si el hosting aún no vence, la renovación quedará programada para el día siguiente al vencimiento actual.</div>
            </div>
            <div className="flex justify-end gap-3 border-t bg-gray-50 px-6 py-4">
              <button type="button" onClick={() => setRenewModal(null)} className="rounded-lg bg-gray-200 px-5 py-2 font-medium text-gray-800 hover:bg-gray-300">Cancelar</button>
              <button type="button" onClick={() => void handleRenovar()} disabled={renewing} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 font-medium text-white hover:bg-emerald-700 disabled:bg-gray-400"><RefreshCw size={16} />{renewing ? "Procesando..." : "Confirmar"}</button>
            </div>
          </div>
        </div>
      )}

      {documentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Cotizaciones referenciales
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {documentModal.empresa} - {documentModal.dominio}
                </p>
              </div>
              <button
                onClick={() => setDocumentModal(null)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              >
                <XCircle size={20} />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 px-4 py-8 text-center transition hover:bg-blue-50">
                <Upload className="mb-3 text-blue-600" size={28} />
                <span className="font-semibold text-blue-800">
                  {uploadingDocuments ? "Subiendo documentos..." : "Subir PDFs de cotización referencial"}
                </span>
                <span className="mt-1 text-xs text-gray-500">
                  Puedes seleccionar uno o varios archivos PDF.
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="hidden"
                  disabled={uploadingDocuments}
                  onChange={(event) => void handleUploadDocumentos(event.target.files)}
                />
              </label>

              <div>
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-gray-500">
                  Documentos subidos ({documentModal.documentos.length})
                </h3>

                {documentModal.documentos.length > 0 ? (
                  <div className="space-y-2">
                    {documentModal.documentos.map((documento) => (
                      <div
                        key={documento.id}
                        className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <a
                          href={documento.url || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-w-0 items-center gap-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
                        >
                          <FileText size={18} className="shrink-0" />
                          <span className="truncate">
                            {documento.nombre_original || "Documento PDF"}
                          </span>
                        </a>

                        <button
                          onClick={() => void handleDeleteDocumento(documento.id)}
                          disabled={deletingDocumentId === documento.id}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                        >
                          <Trash2 size={14} />
                          {deletingDocumentId === documento.id ? "Eliminando..." : "Eliminar"}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                    Aún no hay documentos referenciales para este hosting.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

