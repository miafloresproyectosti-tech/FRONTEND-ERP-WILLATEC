import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useNotifications } from "../NotificationContext";
import { useAuth } from "../AuthContext";
import { useLocation } from "react-router-dom";
import {
  getActiveClientesSearchCached,
  type Cliente,
} from "../services/cliente.service";
import {
  getExternalItems,
  getProductosPaginated,
  type Producto,
} from "../services/producto.service";
import { getPlantillas } from "../services/plantilla.service";
import { getPlataformas } from "../services/plataforma.service";
import {
  getCotizacionEjecutivos,
  type CotizacionEjecutivo,
} from "../services/cotizacion.service";
import { recalcularItems } from "../utils/recalcularItems";
import {
  isPlantillaAlquiler,
  detectPlantillaMonedaId,
} from "../utils/plantillas";
import { CotizacionResumen } from "../components/cotizaciones/CotizacionResumen";
import { CotizacionGeneralForm } from "../components/cotizaciones/CotizacionGeneralForm";
import { CotizacionItemsTable } from "../components/cotizaciones/CotizacionItemsTable";
import type { ItemForm } from "../types/cotizaciones.type";
import { normalizeStorageImageUrl } from "../utils/storageImage";
import { normalizeRole } from "../utils/permissions";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { ExportModal } from "../components/cotizaciones/modals/ExportModal";
import { ItemTypeModal } from "../components/cotizaciones/modals/ItemTypeModal";
import { ProductModal } from "../components/cotizaciones/modals/ProductModal";
import { ItemFormModal } from "../components/cotizaciones/modals/ItemFormModal";
import { CostosModal } from "../components/cotizaciones/modals/CostosModal";
import { CotizacionCambiosModal } from "../components/cotizaciones/modals/CotizacionCambiosModal";
import { getMonedas, type Moneda } from "../services/moneda.service";
import {
  getMonedaId,
  getMonedaCodigo,
  getMonedaSimbolo,
} from "../utils/monedas";
import {
  getCotizacion,
  createCotizacion,
  updateCotizacion,
  enviarCotizacionRevision,
  cancelarRevisionCotizacion,
  aprobarCotizacion,
  rechazarCotizacion,
  getCotizacionHistorial,
  getCotizacionVersiones,
  solicitarModificacionCotizacion,
  getCotizacionModificacion,
  updateCotizacionModificacion,
  enviarModificacionRevision,
  cancelarModificacionCotizacion,
  aprobarModificacionCotizacion,
  rechazarModificacionCotizacion,
  getCotizacionesCount,
  reorderCotizacionItems,
  // deleteItem,
  exportarCotizacionPdf,
  exportarVersionCotizacionPdf,
  descargarPdfCotizacion,
  type Cotizacion,
  type CotizacionItem,
  type CotizacionCostosAdicional,
  type CotizacionHistorial,
  type CotizacionModificacion,
  type CotizacionVersion,
  type CotizacionVersionesResponse,
} from "../services/cotizacion.service";
import {
  addCotizacionRelacionada,
  getOportunidad,
  getOportunidadArchivo,
  getOportunidadByCotizacion,
} from "../services/licitaciones.service";
import type { Oportunidad, OportunidadArchivo } from "../types/licitaciones";
import {
  canPreviewFile,
  downloadFile,
  openFileInNewTab,
} from "../utils/licitaciones";

import {
  ArrowLeft,
  Save,
  Send,
  CheckCircle,
  FileSpreadsheet,
  Loader2,
  DollarSign,
  Check,
  XCircle,
  UserCheck,
  History,
  GitBranch,
  Briefcase,
  CalendarClock,
  Building2,
  ExternalLink,
  Eye,
  Download,
  FileText,
  GitCompareArrows,
  ChevronDown,
  ChevronUp,
  Clock3,
  MessageSquareText,
  RotateCcw,
  Copy,
} from "lucide-react";

const ESTADO_COTIZACION_APROBADA_ID = 4;
const COTIZACION_DRAFT_VERSION = 1;
const COTIZACION_DRAFT_PREFIX = "erp_cotizacion_draft";
const UNSAVED_CHANGES_MESSAGE =
  "Tienes cambios sin guardar en esta cotizacion. Si sales ahora, podrias perderlos.";
const OPORTUNIDAD_TIPO_LABELS: Record<string, string> = {
  licitacion: "Licitacion",
  privado: "Privado",
  wherex: "WHEREX",
};
const OPORTUNIDAD_FORMA_PAGO_LABELS: Record<string, string> = {
  credito_15: "Credito 15 dias",
  credito_30: "Credito 30 dias",
  al_contado: "Al contado",
};

interface CotizacionLocalDraft {
  version: number;
  savedAt: string;
  payload: any;
  reason?: "autosave" | "conflict";
}

interface OpportunitySummary {
  id: string;
  tipo: string;
  empresa: string;
  requerimiento: string;
  vigencia: string;
  categoria: string;
  garantia: string;
  plazo: string;
  formaPago: string;
  destinoEntrega: string;
  observacion: string;
  comentarios: string;
  carpetaServidor: string;
  wherexId: string;
  wherexUrl: string;
}

const getLocalDateString = (value?: string | null) => {
  const date = value ? new Date(value) : new Date();

  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-CA");
  }

  return date.toLocaleDateString("en-CA");
};

const PLANTILLA_IDS_CON_IGV = new Set([3, 5]);
const PLANTILLA_IDS_CON_REGLA_IGV = new Set([1, 2, 3, 4, 5]);

const plantillaIncluyeIgv = (
  plantillaId: number,
  plantilla?: { incluye_igv?: boolean },
) => {
  const id = Number(plantillaId);

  if (PLANTILLA_IDS_CON_REGLA_IGV.has(id)) {
    return PLANTILLA_IDS_CON_IGV.has(id);
  }

  return Boolean(plantilla?.incluye_igv);
};

const toFiniteNumber = (value: unknown) => {
  const numericValue = Number(value);

  return Number.isFinite(numericValue) ? numericValue : 0;
};

const roundMoney = (value: number) => Number(value.toFixed(2));

const getProductoPrecioBase = (producto: Producto) => {
  const precio = [
    producto.precio_referencial,
    producto.precio_venta,
    producto.costo_unitario,
    producto.costo_base,
    (producto as { precio?: number | string | null }).precio,
  ]
    .map(toFiniteNumber)
    .find((value) => value > 0);

  return precio ?? 0;
};

const calcularPrecioProductoCatalogo = (
  producto: Producto,
  targetMonedaId: number,
  targetIncluyeIgv: boolean,
  tipoCambioSolesADolar: number,
  tipoCambioDolarASoles: number,
  monedas: Moneda[],
) => {
  const sourceValue = getProductoPrecioBase(producto);

  const sourceMonedaId = producto.moneda_id ?? getMonedaId(monedas, "USD");

  const sourceCodigo = getMonedaCodigo(monedas, sourceMonedaId);

  const targetCodigo = getMonedaCodigo(monedas, targetMonedaId);

  if (
    (sourceCodigo !== "PEN" && sourceCodigo !== "USD") ||
    (targetCodigo !== "PEN" && targetCodigo !== "USD")
  ) {
    throw new Error("Moneda no válida para la conversión del producto.");
  }

  const sourceIncluyeIgv = sourceCodigo === "PEN";

  const usdToPen = tipoCambioDolarASoles > 0 ? tipoCambioDolarASoles : 3.5;

  const penToUsd = tipoCambioSolesADolar > 0 ? tipoCambioSolesADolar : 3.3;

  if (sourceCodigo === targetCodigo) {
    if (sourceCodigo === "USD" || sourceIncluyeIgv === targetIncluyeIgv) {
      return roundMoney(sourceValue);
    }

    return roundMoney(
      sourceIncluyeIgv ? sourceValue / 1.18 : sourceValue * 1.18,
    );
  }

  const solesSinIgv =
    sourceCodigo === "USD"
      ? sourceValue * usdToPen
      : sourceIncluyeIgv
        ? sourceValue / 1.18
        : sourceValue;

  if (targetCodigo === "USD") {
    return roundMoney(solesSinIgv / penToUsd);
  }

  return roundMoney(targetIncluyeIgv ? solesSinIgv * 1.18 : solesSinIgv);
};

const convertirPrecioExternoAPlantilla = (
  value: number | string | null | undefined,
  sourceMonedaId: number | null | undefined,
  sourceIncluyeIgv: boolean | null | undefined,
  targetMonedaId: number,
  targetIncluyeIgv: boolean,
  tipoCambioSolesADolar: number,
  tipoCambioDolarASoles: number,
  monedas: Moneda[],
) => {
  const sourceValue = toFiniteNumber(value);

  const sourceCodigo = getMonedaCodigo(
    monedas,
    sourceMonedaId ?? targetMonedaId,
  );

  const targetCodigo = getMonedaCodigo(monedas, targetMonedaId);

  if (
    (sourceCodigo !== "PEN" && sourceCodigo !== "USD") ||
    (targetCodigo !== "PEN" && targetCodigo !== "USD")
  ) {
    throw new Error(
      "Moneda no válida para la conversión del producto externo.",
    );
  }

  const usdToPen = tipoCambioDolarASoles > 0 ? tipoCambioDolarASoles : 3.5;

  const penToUsd = tipoCambioSolesADolar > 0 ? tipoCambioSolesADolar : 3.3;

  if (sourceCodigo === targetCodigo) {
    if (sourceCodigo === "USD" || sourceIncluyeIgv === targetIncluyeIgv) {
      return roundMoney(sourceValue);
    }

    return roundMoney(
      sourceIncluyeIgv ? sourceValue / 1.18 : sourceValue * 1.18,
    );
  }

  const solesSinIgv =
    sourceCodigo === "USD"
      ? sourceValue * usdToPen
      : sourceIncluyeIgv
        ? sourceValue / 1.18
        : sourceValue;

  if (targetCodigo === "USD") {
    return roundMoney(solesSinIgv / penToUsd);
  }

  return roundMoney(targetIncluyeIgv ? solesSinIgv * 1.18 : solesSinIgv);
};

export function CotizacionDetail() {
  const navigate = useNavigate();
  const { id, modificacionId } = useParams<{
    id: string;
    modificacionId: string;
  }>();
  const location = useLocation();
  const { user, hasPermission } = useAuth();
  const { showToast, addNotification } = useNotifications();

  const isModificationMode = Boolean(modificacionId);
  const currentModificacionId = modificacionId
    ? parseInt(modificacionId)
    : null;
  const isNewCotizacion =
    !isModificationMode &&
    (id === "new" || location.pathname === "/cotizaciones/new");
  const isEditing = !isModificationMode && id !== "new" && id !== undefined;
  const currentCotizacionId = id && !isModificationMode ? parseInt(id) : null;
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const [exportandoVersionId, setExportandoVersionId] = useState<number | null>(
    null,
  );

  // ====== STATE MANAGEMENT ======
  const [loading, setLoading] = useState(isEditing || isModificationMode);
  const [saving, setSaving] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isSendingReview, setIsSendingReview] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [availableDraft, setAvailableDraft] =
    useState<CotizacionLocalDraft | null>(null);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [conflictDraftNeedsReload, setConflictDraftNeedsReload] =
    useState(false);
  const baselineDraftRef = useRef<string>("");
  const lastSavedDraftRef = useRef<string>("");
  const allowNextNavigationRef = useRef(false);

  //LOCALIZACIÓN
  const opportunityContext = useMemo(() => {
    const params = new URLSearchParams(location.search);

    return {
      id: params.get("oportunidad_id") || "",
      tipo: params.get("oportunidad_tipo") || "",
      empresa: params.get("oportunidad_empresa") || "",
      requerimiento: params.get("oportunidad_requerimiento") || "",
      vigencia: params.get("oportunidad_vigencia") || "",
      categoria: params.get("oportunidad_categoria") || "",
      garantia: params.get("oportunidad_garantia") || "",
      plazo: params.get("oportunidad_plazo") || "",
      formaPago: params.get("oportunidad_forma_pago") || "",
      destinoEntrega: params.get("oportunidad_destino_entrega") || "",
      observacion: params.get("oportunidad_observacion") || "",
      comentarios: params.get("oportunidad_comentarios") || "",
      carpetaServidor: params.get("oportunidad_carpeta_servidor") || "",
      wherexId: params.get("oportunidad_wherex_id") || "",
      wherexUrl: params.get("oportunidad_wherex_url") || "",
    };
  }, [location.search]);
  const hasOpportunityContext = Boolean(opportunityContext.id);
  const [linkedOpportunity, setLinkedOpportunity] =
    useState<Oportunidad | null>(null);
  const [linkedOpportunityLoading, setLinkedOpportunityLoading] =
    useState(false);
  const [showOpportunityFiles, setShowOpportunityFiles] = useState(false);
  const [previewOpportunityFile, setPreviewOpportunityFile] =
    useState<OportunidadArchivo | null>(null);
  const [loadingOpportunityFileId, setLoadingOpportunityFileId] = useState<
    string | null
  >(null);

  const isViewMode = location.pathname.includes("/view");
  const draftScope = isModificationMode
    ? `modificacion-${currentModificacionId || "new"}`
    : currentCotizacionId
      ? `cotizacion-${currentCotizacionId}`
      : "cotizacion-new";
  const draftStorageKey = `${COTIZACION_DRAFT_PREFIX}:${user?.id || "anon"}:${draftScope}`;

  // Cotización header
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [clienteId, setClienteId] = useState<number | null>(null);
  const selectedClienteIdRef = useRef<number | null>(null);
  const [plantillaId, setPlantillaId] = useState<number>(1);
  const [plataformaId, setPlataformaId] = useState<number>(1);
  const [fecha, setFecha] = useState("");
  const [validezDias, setValidezDias] = useState<number | undefined>(30);
  const [plantillas, setPlantillas] = useState<
    {
      id: number;
      nombre: string;
      incluye_igv: boolean;
      formato_pdf?: string;
      moneda_id?: number;
      codigo_moneda?: string;
    }[]
  >([]);
  const [plataformas, setPlataformas] = useState<
    { id: number; nombre: string }[]
  >([]);
  const [monedas, setMonedas] = useState<Moneda[]>([]);
  const [monedasLoading, setMonedasLoading] = useState(true);
  const [monedasError, setMonedasError] = useState(false);

  const [monedaId, setMonedaId] = useState<number>(0);

  const monedaPenId = getMonedaId(monedas, "PEN");
  const monedaUsdId = getMonedaId(monedas, "USD");
  const [tipoCambioSolesADolar, setTipoCambioSolesADolar] =
    useState<number>(3.3);
  const [tipoCambioDolarASoles, setTipoCambioDolarASoles] =
    useState<number>(3.5);
  const [modoDistribucion, setModoDistribucion] = useState<
    "POR_ITEM" | "POR_CANTIDAD"
  >("POR_ITEM");
  const [titulo, setTitulo] = useState("");
  const [formaPago, setFormaPago] = useState("CRÉDITO 30 DÍAS");
  const [adelanto, setAdelanto] = useState(false);
  const [adelantoPorcentaje, setAdelantoPorcentaje] = useState("");
  const [cuotaMensual, setCuotaMensual] = useState(false);
  const [cuotaMensualMeses, setCuotaMensualMeses] = useState(12);
  const [entregaProvincia, setEntregaProvincia] = useState(false);
  const [entregaDestino, setEntregaDestino] = useState("");
  const [entregaMultidestino, setEntregaMultidestino] = useState(false);
  const [clienteContacto, setClienteContacto] = useState("");
  const opportunityDefaultsAppliedRef = useRef(false);
  const selectedPlantilla = plantillas.find(
    (plantilla) => Number(plantilla.id) === Number(plantillaId),
  );
  const isAlquilerPlantilla = isPlantillaAlquiler(selectedPlantilla);
  const plantillaMonedaId = detectPlantillaMonedaId(selectedPlantilla, monedas);
  const currentMonedaId = plantillaMonedaId ?? monedaId;
  const currentMonedaCodigo = getMonedaCodigo(monedas, currentMonedaId);
  const currentIncludeIgv = plantillaIncluyeIgv(plantillaId, selectedPlantilla);
  const simboloMoneda = getMonedaSimbolo(monedas, currentMonedaId);
  const monedasReady =
    !monedasLoading &&
    !monedasError &&
    monedaPenId !== null &&
    monedaUsdId !== null;

  // Las cotizaciones nuevas pueden partir de una oportunidad y recibir una
  // configuracion inicial segun su canal. El usuario conserva la posibilidad
  // de cambiar estos valores antes de guardar.
  useEffect(() => {
    if (
      !isNewCotizacion ||
      !hasOpportunityContext ||
      opportunityDefaultsAppliedRef.current
    ) {
      return;
    }

    const tipo = (opportunityContext.tipo || linkedOpportunity?.tipo || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    const defaults =
      tipo === "licitacion"
        ? {
            validez: 30,
            plantilla: "WILLATEC SOLES-ESTADO",
            modo: "POR_CANTIDAD" as const,
            plataforma: "licitacion",
          }
        : tipo === "wherex"
          ? {
              validez: 10,
              plantilla: "WILLATEC SOLES",
              modo: "POR_ITEM" as const,
              plataforma: "wherex",
            }
          : tipo === "privado"
            ? {
                validez: 10,
                plantilla: "WILLATEC DOLARES",
                modo: "POR_ITEM" as const,
                plataforma: "correo",
              }
            : null;

    if (!defaults) return;

    const normalizeCatalogName = (value: string) =>
      value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .trim();

    const plantilla = plantillas.find(
      (item) =>
        normalizeCatalogName(item.nombre) ===
        normalizeCatalogName(defaults.plantilla),
    );
    const plataforma = plataformas.find((item) =>
      normalizeCatalogName(item.nombre).includes(
        defaults.plataforma.toUpperCase(),
      ),
    );

    // Esperamos ambos catálogos para no marcar como aplicado antes de poder
    // resolver los IDs de plantilla y plataforma del ambiente actual.
    if (!plantilla || !plataforma) return;

    setValidezDias(defaults.validez);
    setPlantillaId(Number(plantilla.id));
    setModoDistribucion(defaults.modo);
    setPlataformaId(Number(plataforma.id));
    opportunityDefaultsAppliedRef.current = true;
  }, [
    hasOpportunityContext,
    isNewCotizacion,
    linkedOpportunity?.tipo,
    opportunityContext.tipo,
    plantillas,
    plataformas,
  ]);

  useEffect(() => {
    if (
      !hasOpportunityContext ||
      isEditing ||
      isModificationMode ||
      titulo.trim()
    )
      return;

    setTitulo(
      opportunityContext.requerimiento ||
        `Cotizacion ${opportunityContext.empresa}`.trim(),
    );
  }, [
    hasOpportunityContext,
    isEditing,
    isModificationMode,
    opportunityContext.empresa,
    opportunityContext.requerimiento,
    titulo,
  ]);

  // Listas
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clientesLoading, setClientesLoading] = useState(false);
  const [items, setItems] = useState<CotizacionItem[]>([]);
  const [costos, setCostos] = useState<CotizacionCostosAdicional[]>([]);
  const [historial, setHistorial] = useState<CotizacionHistorial[]>([]);
  const [loadedCotizacionUpdatedAt, setLoadedCotizacionUpdatedAt] = useState<
    string | null
  >(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [productosSearchTerm, setProductosSearchTerm] = useState("");
  const debouncedProductosSearchTerm = useDebouncedValue(
    productosSearchTerm,
    350,
  );
  const [productosLoading, setProductosLoading] = useState(false);
  const [productosTotal, setProductosTotal] = useState(0);
  const [usuarios, setUsuarios] = useState<CotizacionEjecutivo[]>([]);
  const [externalItemSuggestions, setExternalItemSuggestions] = useState<
    ItemForm[]
  >([]);
  const multidestinoMissingDestinoWarnedRef = useRef(false);

  useEffect(() => {
    selectedClienteIdRef.current = clienteId;
  }, [clienteId]);

  useEffect(() => {
    if (!entregaMultidestino) {
      multidestinoMissingDestinoWarnedRef.current = false;
      return;
    }

    const hasMissingDestino = items.some((item) =>
      item.destinos_entrega?.length
        ? item.destinos_entrega.some(
            (destino) => !destino.destino_entrega?.trim(),
          )
        : !item.destino_entrega?.trim(),
    );

    if (!hasMissingDestino || multidestinoMissingDestinoWarnedRef.current)
      return;

    multidestinoMissingDestinoWarnedRef.current = true;
    showToast({
      title: "Destino pendiente",
      description:
        "Hay items sin destino asignado. Se asumiran como Lima Metropolitana; asigna su destino y costo adicional si corresponde.",
      type: "warning",
      duration: 5000,
    } as any);
  }, [entregaMultidestino, items, showToast]);

  const searchActiveClientes = useCallback(async (search = "") => {
    try {
      setClientesLoading(true);
      const data = await getActiveClientesSearchCached(search);
      setClientes((currentClientes) => {
        const selectedClienteId = selectedClienteIdRef.current;
        const selectedCliente = selectedClienteId
          ? currentClientes.find(
              (cliente) => Number(cliente.id) === Number(selectedClienteId),
            )
          : undefined;

        if (
          selectedCliente &&
          !data.some(
            (cliente) => Number(cliente.id) === Number(selectedCliente.id),
          )
        ) {
          return [selectedCliente, ...data];
        }

        return data;
      });
    } catch (error) {
      console.error(error);
    } finally {
      setClientesLoading(false);
    }
  }, []);

  // Estado de delegación
  const [delegadoId, setDelegadoId] = useState<number | null>(null);
  const [delegadoSelectionId, setDelegadoSelectionId] = useState<number | null>(
    null,
  );
  const [showDelegacionModal, setShowDelegacionModal] = useState(false);
  const [delegadoCotizacionId, setDelegadoCotizacionId] = useState<
    number | null
  >(null);
  const [delegadoCotizacionSelectionId, setDelegadoCotizacionSelectionId] =
    useState<number | null>(null);
  const [showDelegacionEdicionModal, setShowDelegacionEdicionModal] =
    useState(false);

  useEffect(() => {
    if (showDelegacionModal) {
      setDelegadoSelectionId(delegadoId);
    }
  }, [showDelegacionModal, delegadoId]);

  useEffect(() => {
    if (showDelegacionEdicionModal) {
      setDelegadoCotizacionSelectionId(delegadoCotizacionId);
    }
  }, [showDelegacionEdicionModal, delegadoCotizacionId]);

  // UI State
  const [editingItem, setEditingItem] = useState<CotizacionItem | null>(null);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [showItemFormModal, setShowItemFormModal] = useState(false);
  const [showItemTypeModal, setShowItemTypeModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showCostosModal, setShowCostosModal] = useState(false);
  const [showRechazoModal, setShowRechazoModal] = useState(false);
  const [comentarioRechazo, setComentarioRechazo] = useState("");
  const [comentarioReenvioRevision, setComentarioReenvioRevision] =
    useState("");
  const [showSolicitudModificacionModal, setShowSolicitudModificacionModal] =
    useState(false);
  const [motivoModificacion, setMotivoModificacion] = useState("");
  const [versionOrigenId, setVersionOrigenId] = useState<number | null>(null);
  const [cargandoVersiones, setCargandoVersiones] = useState(false);
  const [solicitandoModificacion, setSolicitandoModificacion] = useState(false);
  const [modificacion, setModificacion] =
    useState<CotizacionModificacion | null>(null);
  const [versionesInfo, setVersionesInfo] =
    useState<CotizacionVersionesResponse | null>(null);
  const [selectedVersion, setSelectedVersion] =
    useState<CotizacionVersion | null>(null);
  const [comparacionVersion, setComparacionVersion] = useState<{
    anterior: CotizacionVersion;
    nueva: CotizacionVersion;
  } | null>(null);
  const [showCambiosModal, setShowCambiosModal] = useState(false);
  const [modificacionCompararId, setModificacionCompararId] = useState<
    number | null
  >(null);
  const [historialExpandido, setHistorialExpandido] = useState(true);
  const [comentarioRevisionModificacion, setComentarioRevisionModificacion] =
    useState("");
  const [isCancelling, setIsCancelling] = useState(false);

  const [estadoCotizacionId, setEstadoCotizacionId] = useState<number>(1);

  const linkedOpportunityCotizacionId =
    currentCotizacionId ||
    modificacion?.cotizacion_id ||
    cotizacion?.id ||
    null;

  useEffect(() => {
    const oportunidadId = opportunityContext.id;

    if (!oportunidadId && (!linkedOpportunityCotizacionId || loading)) {
      setLinkedOpportunity(null);
      return;
    }

    let cancelled = false;
    setLinkedOpportunityLoading(true);

    const request = oportunidadId
      ? getOportunidad(oportunidadId, { includeFileData: false })
      : getOportunidadByCotizacion(linkedOpportunityCotizacionId as number);

    request
      .then((opportunity) => {
        if (!cancelled) {
          setLinkedOpportunity(opportunity);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedOpportunity(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLinkedOpportunityLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [linkedOpportunityCotizacionId, loading, opportunityContext.id]);

  const opportunitySummary = useMemo<OpportunitySummary>(() => {
    if (linkedOpportunity) {
      return {
        id: linkedOpportunity.id,
        tipo: linkedOpportunity.tipo || "",
        empresa: linkedOpportunity.empresa || "",
        requerimiento: linkedOpportunity.requerimiento || "",
        vigencia: linkedOpportunity.vigencia || "",
        categoria: linkedOpportunity.categoria || "",
        garantia: linkedOpportunity.garantia || "",
        plazo: linkedOpportunity.plazo || "",
        formaPago: linkedOpportunity.formaPago || "",
        destinoEntrega: linkedOpportunity.destinoEntrega || "",
        observacion: linkedOpportunity.observacion || "",
        comentarios: linkedOpportunity.comentariosGenerales || "",
        carpetaServidor: linkedOpportunity.carpetaServidor || "",
        wherexId: linkedOpportunity.wherexId || "",
        wherexUrl: linkedOpportunity.wherexUrl || "",
      };
    }

    return opportunityContext;
  }, [linkedOpportunity, opportunityContext]);

  const opportunityFiles = useMemo(() => {
    if (!linkedOpportunity) return [];

    return [
      linkedOpportunity.tdr,
      ...(linkedOpportunity.archivos || []),
    ].filter(Boolean) as OportunidadArchivo[];
  }, [linkedOpportunity]);

  const hasOpportunitySummary = Boolean(opportunitySummary.id);

  const cacheOpportunityFile = useCallback((file: OportunidadArchivo) => {
    setLinkedOpportunity((current) => {
      if (!current) return current;

      return {
        ...current,
        tdr: current.tdr?.id === file.id ? file : current.tdr,
        archivos: (current.archivos || []).map((archivo) =>
          archivo.id === file.id ? file : archivo,
        ),
      };
    });
  }, []);

  const loadOpportunityFile = useCallback(
    async (file: OportunidadArchivo) => {
      if (file.dataUrl) return file;

      setLoadingOpportunityFileId(file.id);
      try {
        const hydratedFile = await getOportunidadArchivo(file.id);
        cacheOpportunityFile(hydratedFile);
        return hydratedFile;
      } catch (error) {
        showToast({
          title: "No se pudo cargar el archivo" + error,
          description: "Intenta nuevamente en unos segundos.",
          type: "warning",
        });
        return null;
      } finally {
        setLoadingOpportunityFileId(null);
      }
    },
    [cacheOpportunityFile, showToast],
  );

  const handlePreviewOpportunityFile = useCallback(
    async (file: OportunidadArchivo) => {
      const hydratedFile = await loadOpportunityFile(file);
      if (hydratedFile) {
        setPreviewOpportunityFile(hydratedFile);
      }
    },
    [loadOpportunityFile],
  );

  const handleDownloadOpportunityFile = useCallback(
    async (file: OportunidadArchivo) => {
      const hydratedFile = await loadOpportunityFile(file);
      if (hydratedFile) {
        downloadFile(hydratedFile);
      }
    },
    [loadOpportunityFile],
  );

  // tipoCambio es ahora estado editable por el usuario

  // Verificar permisos del usuario actual sobre la cotización
  const userRole = normalizeRole(user?.role);
  const isSuperAdmin = userRole === "SUPERADMIN";
  const canOpenOportunidades = hasPermission("licitaciones");
  const canCreateCotizacion = hasPermission("cotizaciones.crear");
  const currentEstadoCotizacionId = Number(estadoCotizacionId);
  const currentDelegadoId =
    delegadoId === null || delegadoId === undefined ? null : Number(delegadoId);
  const currentDelegadoCotizacionId = isModificationMode
    ? delegadoCotizacionId
    : (cotizacion?.delegado_cotizacion_id ??
      (cotizacion as any)?.delegadoCotizacionId ??
      delegadoCotizacionId);
  const currentDelegadoCotizacionIdNumber =
    currentDelegadoCotizacionId === null ||
    currentDelegadoCotizacionId === undefined
      ? null
      : Number(currentDelegadoCotizacionId);
  const isCotizacionCreator = Boolean(
    cotizacion && user && Number(cotizacion.user_id) === Number(user.id),
  );
  const isCotizacionEditDelegate = Boolean(
    cotizacion && user && currentDelegadoCotizacionIdNumber === Number(user.id),
  );
  const canViewGanancia = isNewCotizacion
    ? canCreateCotizacion
    : isCotizacionCreator || isSuperAdmin;
  const canEditCotizacion = isNewCotizacion
    ? canCreateCotizacion
    : isCotizacionCreator || isCotizacionEditDelegate;
  const isCotizacionAprobada =
    currentEstadoCotizacionId === ESTADO_COTIZACION_APROBADA_ID;
  const modificacionPendiente =
    versionesInfo?.modificaciones?.find(
      (item) => item.estado === "borrador" || item.estado === "en_revision",
    ) || null;
  const canEditModificacion = Boolean(
    isModificationMode &&
    modificacion &&
    (modificacion.estado === "borrador" ||
      modificacion.estado === "rechazada" ||
      modificacion.estado === "en_revision") &&
    (isCotizacionCreator ||
      isCotizacionEditDelegate ||
      Number(modificacion.requested_by) === Number(user?.id)),
  );
  const isModificacionRechazadaEditable = Boolean(
    isModificationMode &&
    modificacion?.estado === "rechazada" &&
    canEditModificacion,
  );
  const canReviewModificacion = Boolean(
    isModificationMode &&
    modificacion?.estado === "en_revision" &&
    user &&
    (isSuperAdmin || userRole === "ADMIN"),
  );
  const canRequestModificacion = Boolean(
    !isModificationMode &&
    currentCotizacionId &&
    isCotizacionAprobada &&
    canEditCotizacion &&
    !modificacionPendiente,
  );
  const canDelegateModificationEdit = Boolean(
    isModificationMode && canEditModificacion,
  );
  const canDelegateCotizacionEdit = Boolean(
    (currentCotizacionId &&
      cotizacion &&
      isCotizacionCreator &&
      !isCotizacionAprobada) ||
    canDelegateModificationEdit,
  );
  const canSendCotizacionToReview = Boolean(
    currentCotizacionId && currentEstadoCotizacionId === 1 && canEditCotizacion,
  );
  const canCancelCotizacionReview = Boolean(
    currentCotizacionId && currentEstadoCotizacionId === 2 && canEditCotizacion,
  );
  const canCancelModificacion = Boolean(
    isModificationMode &&
    canEditModificacion &&
    modificacion &&
    ["borrador", "en_revision"].includes(modificacion.estado),
  );
  const canReviewCotizacion = Boolean(
    currentEstadoCotizacionId === 2 &&
    user &&
    (isSuperAdmin || currentDelegadoId === Number(user.id)),
  );
  const shouldReturnToPendingReview = isSuperAdmin || userRole === "ADMIN";
  const pendingReviewPath = "/cotizaciones?estado=pendientes_revision";
  const navigateAfterReview = async () => {
    if (!shouldReturnToPendingReview) return false;

    try {
      const pendingCount = await getCotizacionesCount(
        { pendienteRevision: true },
        { force: true },
      );
      navigate(pendingCount > 0 ? pendingReviewPath : "/cotizaciones", {
        replace: true,
      });
    } catch (error) {
      console.error("No se pudo validar pendientes de aprobacion:", error);
      navigate(pendingReviewPath, { replace: true });
    }

    return true;
  };
  const canChangeReviewEstado = Boolean(
    user && (isSuperAdmin || currentDelegadoId === Number(user.id)),
  );
  const isNewCotizacionBlockedForRole = Boolean(
    isNewCotizacion && user && !canCreateCotizacion,
  );
  const isCotizacionReadOnly = selectedVersion
    ? true
    : isModificationMode
      ? !canEditModificacion
      : isNewCotizacion
        ? isNewCotizacionBlockedForRole
        : isViewMode || !canEditCotizacion || isCotizacionAprobada;

  useEffect(() => {
    if (!user || !isNewCotizacion || canCreateCotizacion) return;

    showToast({
      title: "Acceso de solo lectura",
      description:
        "Tu rol puede ver cotizaciones y gestionar OC, pero no crear cotizaciones.",
      type: "warning",
    });
    navigate("/cotizaciones", { replace: true });
  }, [canCreateCotizacion, isNewCotizacion, navigate, showToast, user]);

  useEffect(() => {
    if (!cotizacion) return;

    setEstadoCotizacionId(Number(cotizacion.estado_cotizacion_id));
  }, [cotizacion]);

  const handleSetMonedaId = (id: number): boolean => {
    if (!monedasReady || isCotizacionReadOnly) {
      return false;
    }

    const targetId = Number(id);

    const monedaDestino = getMonedaCodigo(monedas, targetId);

    const monedaOrigen = getMonedaCodigo(monedas, monedaId);

    if (monedaDestino !== "PEN" && monedaDestino !== "USD") {
      showToast({
        title: "Moneda inválida",
        description: "Selecciona una moneda válida.",
        type: "warning",
      });

      return false;
    }

    if (targetId === monedaId) {
      return true;
    }

    // Inicialización sin importes que convertir.
    if (monedaId === 0 && items.length === 0 && costos.length === 0) {
      setMonedaId(targetId);
      return true;
    }

    // No convertir mientras se recupera una cotización.
    if (isInitialLoad) {
      return false;
    }

    if (monedaOrigen !== "PEN" && monedaOrigen !== "USD") {
      showToast({
        title: "Moneda de origen inválida",
        description:
          "No se puede determinar la moneda de los importes actuales.",
        type: "warning",
      });

      return false;
    }

    let convertirMultiplicador = 1;

    if (monedaOrigen === "PEN" && monedaDestino === "USD") {
      if (
        !Number.isFinite(tipoCambioSolesADolar) ||
        tipoCambioSolesADolar <= 0
      ) {
        showToast({
          title: "Tipo de cambio inválido",
          description: "Ingresa un tipo de cambio válido de soles a dólares.",
          type: "warning",
        });

        return false;
      }

      convertirMultiplicador = 1 / tipoCambioSolesADolar;
    }

    if (monedaOrigen === "USD" && monedaDestino === "PEN") {
      if (
        !Number.isFinite(tipoCambioDolarASoles) ||
        tipoCambioDolarASoles <= 0
      ) {
        showToast({
          title: "Tipo de cambio inválido",
          description: "Ingresa un tipo de cambio válido de dólares a soles.",
          type: "warning",
        });

        return false;
      }

      convertirMultiplicador = tipoCambioDolarASoles;
    }

    const convertirMonto = (
      valor: number | string | null | undefined,
    ): number => {
      return Number((Number(valor || 0) * convertirMultiplicador).toFixed(2));
    };

    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        costo_base: convertirMonto(item.costo_base),
        costo_unitario: convertirMonto(item.costo_unitario),
        costo_total: convertirMonto(item.costo_total),
        precio_venta: convertirMonto(item.precio_venta),
        subtotal: convertirMonto(item.subtotal),
        ganancia: convertirMonto(item.ganancia),
      })),
    );

    setCostos((prev) =>
      prev.map((costo) => ({
        ...costo,
        monto: convertirMonto(costo.monto),
      })),
    );

    setMonedaId(targetId);

    return true;
  };

  const normalizeItemProveedores = (
    item: {
      proveedores?: ItemForm["proveedores"];
      proveedor?: string | null;
      link_proveedor?: string | null;
    } = {},
  ) => {
    const proveedores =
      Array.isArray(item.proveedores) && item.proveedores.length > 0
        ? item.proveedores
        : [
            {
              nombre: item.proveedor || "",
              link: item.link_proveedor || "",
              precio: null,
              notas: "",
            },
          ];

    return proveedores.map((proveedor, index) => ({
      ...proveedor,
      proveedor_id: proveedor.proveedor_id ?? null,
      nombre: proveedor.nombre || "",
      link: proveedor.link || "",
      precio: proveedor.precio ?? null,
      notas: proveedor.notas || "",
      orden: proveedor.orden ?? index + 1,
    }));
  };

  const getPrimaryProveedor = (proveedores: ItemForm["proveedores"] = []) => {
    const primary = proveedores[0];

    return {
      proveedor: primary?.nombre || "",
      link_proveedor: primary?.link || "",
    };
  };

  const normalizeEditableItems = (rawItems: any[] = []) =>
    rawItems.map((item, index) => {
      const rawImage = item.imagen_url || item.imagen || item.imagen_path || "";
      const imageForPreview = normalizeStorageImageUrl(rawImage);
      const imagePath = item.imagen_path || item.imagen || rawImage || null;

      return {
        ...item,
        id: Number(item.id || Date.now() + index),
        cotizacion_id: Number(
          item.cotizacion_id ||
            currentCotizacionId ||
            modificacion?.cotizacion_id ||
            0,
        ),
        descripcion: item.descripcion || "",
        cantidad: Number(item.cantidad || 0),
        costo_base: Number(item.costo_base || 0),
        costo_unitario: Number(item.costo_unitario || 0),
        costo_total: Number(item.costo_total || 0),
        precio_venta: Number(item.precio_venta || 0),
        subtotal: Number(item.subtotal || 0),
        ganancia: Number(item.ganancia || 0),
        margen: Number(item.margen || 0),
        garantia_meses: Number(item.garantia_meses || 12),
        disponibilidad_tipo: item.disponibilidad_tipo || "stock",
        disponibilidad_dias: Number(item.disponibilidad_dias || 4),
        orden: Number(item.orden || index + 1),
        aplica_costos_adicionales: item.aplica_costos_adicionales ?? true,
        destino_entrega: item.destino_entrega || "",
        destinos_entrega: Array.isArray(item.destinos_entrega)
          ? item.destinos_entrega
          : [],
        tipo: item.tipo || (item.producto_id ? "catalogo" : "externo"),
        imagen: imageForPreview || rawImage,
        imagen_url: imageForPreview || null,
        imagen_path: imagePath,
        proveedores: item.proveedores || [],
      };
    });

  const normalizeEditableCostos = (rawCostos: any[] = []) =>
    rawCostos.map((costo, index) => ({
      ...costo,
      id: Number(costo.id || Date.now() + index),
      cotizacion_id:
        costo.cotizacion_id ??
        currentCotizacionId ??
        modificacion?.cotizacion_id ??
        null,
      tipo: costo.tipo || "viaje",
      monto: Number(costo.monto || 0),
      descripcion: costo.descripcion || "",
      destino_entrega: costo.destino_entrega || "",
    }));

  const applyEditablePayload = (
    payload: any,
    baseCotizacion?: Cotizacion | null,
  ) => {
    const source = payload || {};

    setClienteId(
      Number(source.cliente_id ?? baseCotizacion?.cliente_id ?? 0) || null,
    );
    setPlantillaId(
      Number(source.plantilla_id ?? baseCotizacion?.plantilla_id ?? 1),
    );
    setPlataformaId(
      Number(source.plataforma_id ?? baseCotizacion?.plataforma_id ?? 1),
    );
    setFecha(
      getLocalDateString(
        source.fecha || baseCotizacion?.fecha || baseCotizacion?.created_at,
      ),
    );
    setValidezDias(
      Number(source.validez_dias ?? baseCotizacion?.validez_dias ?? 30),
    );
    setMonedaId(Number(source.moneda_id ?? baseCotizacion?.moneda_id ?? 0));
    setModoDistribucion(
      source.modo_distribucion ||
        baseCotizacion?.modo_distribucion ||
        "POR_ITEM",
    );
    setTitulo(source.titulo ?? baseCotizacion?.titulo ?? "");
    setFormaPago(
      source.forma_pago ?? baseCotizacion?.forma_pago ?? "CRÉDITO 30 DÍAS",
    );
    const porcentajeAdelanto =
      source.adelanto_porcentaje ?? baseCotizacion?.adelanto_porcentaje ?? null;
    setAdelanto(Boolean(source.adelanto ?? baseCotizacion?.adelanto ?? false));
    setAdelantoPorcentaje(porcentajeAdelanto ? String(porcentajeAdelanto) : "");
    setCuotaMensual(
      Boolean(source.cuota_mensual ?? baseCotizacion?.cuota_mensual ?? false),
    );
    setCuotaMensualMeses(
      Number(
        source.cuota_mensual_meses ?? baseCotizacion?.cuota_mensual_meses ?? 12,
      ) || 12,
    );
    setEntregaProvincia(
      Boolean(
        source.entrega_provincia ?? baseCotizacion?.entrega_provincia ?? false,
      ),
    );
    setEntregaDestino(
      source.entrega_destino ?? baseCotizacion?.entrega_destino ?? "",
    );
    setEntregaMultidestino(
      Boolean(
        source.entrega_multidestino ??
        baseCotizacion?.entrega_multidestino ??
        false,
      ),
    );
    setClienteContacto(
      source.cliente_contacto ??
        baseCotizacion?.cliente_contacto ??
        baseCotizacion?.cliente?.contacto ??
        "",
    );
    setDelegadoId(source.delegado_id ?? baseCotizacion?.delegado_id ?? null);
    setDelegadoCotizacionId(
      isModificationMode
        ? (source.delegado_cotizacion_id ?? null)
        : (source.delegado_cotizacion_id ??
            baseCotizacion?.delegado_cotizacion_id ??
            (baseCotizacion as any)?.delegadoCotizacionId ??
            null),
    );
    setItems(
      normalizeEditableItems(source.items || baseCotizacion?.items || []),
    );
    setCostos(
      normalizeEditableCostos(
        source.costos ||
          source.costos_adicionales ||
          baseCotizacion?.costosAdicionales ||
          baseCotizacion?.costos_adicionales ||
          [],
      ),
    );
  };

  const handleSelectVersion = (version: CotizacionVersion) => {
    const snapshotCotizacion = version.snapshot?.cotizacion || {};
    const snapshotPayload = {
      ...snapshotCotizacion,
      items: version.snapshot?.items || [],
      costos: version.snapshot?.costos || [],
      costos_adicionales: version.snapshot?.costos || [],
    };

    setSelectedVersion(version);
    applyEditablePayload(snapshotPayload, cotizacion);
    setEstadoCotizacionId(
      Number(
        (snapshotCotizacion as any).estado_cotizacion_id ||
          ESTADO_COTIZACION_APROBADA_ID,
      ),
    );
  };

  const handleVerCambiosVersion = (version: CotizacionVersion) => {
    if (!versionesInfo) return;

    const anterior = versionesInfo.versiones.find(
      (item) =>
        Number(item.version_number) === Number(version.version_number) - 1,
    );

    if (!anterior) {
      alert("No existe una versión anterior para comparar.");
      return;
    }

    setComparacionVersion({
      anterior,
      nueva: version,
    });
  };

  const handleVolverVersionVigente = () => {
    setSelectedVersion(null);

    if (isModificationMode && modificacion) {
      applyEditablePayload(modificacion.propuesta, cotizacion);
      setEstadoCotizacionId(ESTADO_COTIZACION_APROBADA_ID);
      return;
    }

    if (currentCotizacionId) {
      loadCotizacion();
    }
  };

  const buildItemFromExternalSource = (
    source: Partial<CotizacionItem>,
  ): CotizacionItem => {
    const sourceMonedaId = source.moneda_id ?? currentMonedaId;
    const sourceIncluyeIgv = source.precio_incluye_igv ?? false;
    const costoBase = convertirPrecioExternoAPlantilla(
      source.costo_base ?? source.costo_unitario ?? 0,
      sourceMonedaId,
      sourceIncluyeIgv,
      currentMonedaId,
      currentIncludeIgv,
      tipoCambioSolesADolar,
      tipoCambioDolarASoles,
      monedas,
    );
    const proveedores = normalizeItemProveedores(source).map((proveedor) => ({
      ...proveedor,
      precio:
        proveedor.precio === null || proveedor.precio === undefined
          ? null
          : convertirPrecioExternoAPlantilla(
              proveedor.precio,
              sourceMonedaId,
              sourceIncluyeIgv,
              currentMonedaId,
              currentIncludeIgv,
              tipoCambioSolesADolar,
              tipoCambioDolarASoles,
              monedas,
            ),
    }));
    const primaryProveedor = getPrimaryProveedor(proveedores);
    const image =
      source.imagen || source.imagen_url || source.imagen_path || "";
    const margen = 0;
    const precioVenta =
      margen < 100 ? roundMoney(costoBase / (1 - margen / 100)) : costoBase;

    return {
      id: Date.now(),
      cotizacion_id: currentCotizacionId || 0,
      descripcion: source.descripcion || "",
      cantidad: 1,
      costo_base: costoBase,
      costo_unitario: costoBase,
      costo_total: costoBase,
      precio_venta: precioVenta,
      subtotal: precioVenta,
      ganancia: roundMoney(precioVenta - costoBase),
      margen,
      nota: source.nota || "",
      marca: source.marca || "",
      modelo: source.modelo || "",
      codigo: source.codigo || "",
      unidad_medida: source.unidad_medida || "UND",
      garantia_meses: Number(source.garantia_meses || 12),
      disponibilidad_tipo: source.disponibilidad_tipo || "stock",
      disponibilidad_dias: Number(source.disponibilidad_dias || 4),
      orden: items.length + 1,
      producto_id: source.producto_id,
      producto_externo_id: source.producto_externo_id,
      moneda_id: source.moneda_id,
      precio_incluye_igv: source.precio_incluye_igv,
      plantilla_origen_id: source.plantilla_origen_id,
      plantilla_origen_nombre: source.plantilla_origen_nombre,
      plantilla_ultimo_uso_nombre: source.plantilla_ultimo_uso_nombre,
      estado_cotizacion_item_id: undefined,
      aplica_costos_adicionales: source.aplica_costos_adicionales ?? true,
      tipo: "externo",
      ...primaryProveedor,
      proveedores,
      imagen: image,
      imagen_url: source.imagen_url || image || null,
      imagen_path: source.imagen_path || image || null,
      imagen_eliminada: false,
    };
  };

  // Formularios
  const [itemForm, setItemForm] = useState<ItemForm>({
    id: 1,
    descripcion: "",
    cantidad: 1,
    costo_base: 0,
    precio_venta: 0,
    costo_unitario: 0,
    costo_total: 0,
    ganancia: 0,
    subtotal: 0,
    imagen: "",
    orden: 1,
    cotizacion_id: currentCotizacionId || 0,
    producto_id: undefined,
    producto_externo_id: undefined,
    estado_cotizacion_item_id: undefined,
    aplica_costos_adicionales: true,
    destino_entrega: "",
    destinos_entrega: [],
    tipo: "externo" as "catalogo" | "externo",
    margen: 20,
    nota: "",
    marca: "",
    modelo: "",
    codigo: "",
    unidad_medida: "UND",
    garantia_meses: 12,
    disponibilidad_tipo: "stock" as "stock" | "importacion",
    disponibilidad_dias: 3,
    proveedor: "",
    link_proveedor: "",
    proveedores: [{ nombre: "", link: "", precio: null, notas: "" }],
    importacion_calculo: null,
  });

  useEffect(() => {
    const cantidad = Number(itemForm.cantidad || 0);
    const previewItems = showItemFormModal
      ? editingItemId
        ? items.map((item) =>
            item.id === editingItemId
              ? {
                  ...item,
                  cantidad,
                  costo_base: Number(itemForm.costo_base || 0),
                  margen: Number(itemForm.margen || 0),
                  garantia_meses: Number(itemForm.garantia_meses || 0),
                  aplica_costos_adicionales:
                    itemForm.aplica_costos_adicionales ?? true,
                  destino_entrega: itemForm.destino_entrega || "",
                  destinos_entrega: itemForm.destinos_entrega || [],
                }
              : item,
          )
        : [
            ...items,
            {
              ...itemForm,
              id: -1,
              cantidad,
              costo_base: Number(itemForm.costo_base || 0),
              margen: Number(itemForm.margen || 0),
              garantia_meses: Number(itemForm.garantia_meses || 0),
              aplica_costos_adicionales:
                itemForm.aplica_costos_adicionales ?? true,
              destino_entrega: itemForm.destino_entrega || "",
              destinos_entrega: itemForm.destinos_entrega || [],
            } as CotizacionItem,
          ]
      : items;
    const { items: previewCalculados } = recalcularItems(
      previewItems,
      costos,
      modoDistribucion,
      currentIncludeIgv,
      {
        tipoCalculo: isAlquilerPlantilla ? "ALQUILER" : "VENTA",
        entregaMultidestino,
      },
    );
    const itemCalculado = editingItemId
      ? previewCalculados.find((item) => item.id === editingItemId)
      : previewCalculados.find((item) => item.id === -1);

    if (!itemCalculado) return;

    setItemForm((prev) => {
      const destinosCalculados =
        itemCalculado.destinos_entrega || prev.destinos_entrega || [];
      // Conserva el texto que se esta editando. El calculador normaliza internamente
      // el destino para agrupar costos, pero no debe borrar espacios del input.
      const destinosConValoresCalculados = (prev.destinos_entrega || []).map(
        (destino, index) => {
          const calculado = destinosCalculados[index];
          if (!calculado) return destino;

          return {
            ...destino,
            costo_unitario: calculado.costo_unitario,
            precio_venta: calculado.precio_venta,
            subtotal: calculado.subtotal,
            costo_total: calculado.costo_total,
            ganancia: calculado.ganancia,
          };
        },
      );
      const destinosChanged =
        JSON.stringify(prev.destinos_entrega || []) !==
        JSON.stringify(destinosConValoresCalculados);
      const nextValues = {
        costo_unitario: Number(itemCalculado.costo_unitario || 0),
        costo_total: Number(itemCalculado.costo_total || 0),
        precio_venta: Number(itemCalculado.precio_venta || 0),
        subtotal: Number(itemCalculado.subtotal || 0),
        ganancia: Number(itemCalculado.ganancia || 0),
      };
      const numbersChanged =
        Number(prev.costo_unitario || 0) !== nextValues.costo_unitario ||
        Number(prev.costo_total || 0) !== nextValues.costo_total ||
        Number(prev.precio_venta || 0) !== nextValues.precio_venta ||
        Number(prev.subtotal || 0) !== nextValues.subtotal ||
        Number(prev.ganancia || 0) !== nextValues.ganancia;

      if (!numbersChanged && !destinosChanged) return prev;

      return {
        ...prev,
        ...nextValues,
        ...(destinosChanged
          ? { destinos_entrega: destinosConValoresCalculados }
          : {}),
      };
    });
  }, [
    itemForm.costo_base,
    itemForm.margen,
    itemForm.cantidad,
    itemForm.garantia_meses,
    itemForm.aplica_costos_adicionales,
    itemForm.destino_entrega,
    itemForm.destinos_entrega,
    costos,
    items,
    editingItemId,
    showItemFormModal,
    modoDistribucion,
    currentIncludeIgv,
    isAlquilerPlantilla,
    entregaMultidestino,
  ]);

  const [costoForm, setCostoForm] = useState({
    id: 0,
    cotizacion_id: currentCotizacionId || null,
    tipo: "viaje",
    monto: 0,
    descripcion: "",
    destino_entrega: "",
    imagen_evidencia: null as string | null,
  });

  const handleOpenNewItem = () => {
    if (isCotizacionReadOnly) return;

    setEditingItemId(null);

    setEditingItem(null);

    resetItemForm();

    setShowItemTypeModal(true);
  };

  const handleOpenEditItem = (item: CotizacionItem) => {
    const proveedores = normalizeItemProveedores(item);
    const primaryProveedor = getPrimaryProveedor(proveedores);
    const image =
      normalizeStorageImageUrl(
        item.imagen_url || item.imagen || item.imagen_path || "",
      ) ||
      item.imagen ||
      item.imagen_url ||
      "";
    setEditingItem(item);

    setEditingItemId(item.id);

    setItemForm({
      ...item,
      ...primaryProveedor,
      proveedores,
      imagen: image,
      imagen_url: image || null,
      imagen_path: item.imagen_path || item.imagen || null,
      aplica_costos_adicionales: item.aplica_costos_adicionales ?? true,
      destinos_entrega: item.destinos_entrega || [],
    });

    setShowItemFormModal(true);
  };

  // ====== EFECTOS ======
  // Cargar clientes
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    void searchActiveClientes("");
  }, [searchActiveClientes]);

  // Cargar usuarios (para delegación)
  useEffect(() => {
    const fetchUsuarios = async () => {
      try {
        const data = await getCotizacionEjecutivos();
        setUsuarios(data);
      } catch (error) {
        console.warn("Error al cargar usuarios:", error);
      }
    };
    fetchUsuarios();
  }, []);

  //Cargar Productos:
  useEffect(() => {
    if (isCotizacionReadOnly || !showProductModal) return;

    const fetchProductos = async () => {
      try {
        setProductosLoading(true);
        const response = await getProductosPaginated({
          page: 1,
          perPage: 20,
          search: debouncedProductosSearchTerm,
        });
        setProductos(response.data);
        setProductosTotal(response.total);
      } catch (error) {
        addNotification({
          title: "Error",
          description: "Error al cargar productos" + error,
          message: "Error al cargar productos",
          type: "error",
          duration: 4000,
        } as any);
      } finally {
        setProductosLoading(false);
      }
    };
    void fetchProductos();
  }, [
    addNotification,
    debouncedProductosSearchTerm,
    isCotizacionReadOnly,
    showProductModal,
  ]);

  useEffect(() => {
    if (showProductModal) {
      setProductosSearchTerm("");
    }
  }, [showProductModal]);

  useEffect(() => {
    if (
      isCotizacionReadOnly ||
      !showItemFormModal ||
      itemForm.tipo !== "externo"
    )
      return;

    const fetchExternalSuggestions = async () => {
      try {
        const response = await getExternalItems(1, itemForm.descripcion);
        setExternalItemSuggestions(response.data as ItemForm[]);
      } catch (error) {
        console.warn("Error al cargar sugerencias de items externos:", error);
      }
    };

    const timeout = window.setTimeout(fetchExternalSuggestions, 250);

    return () => window.clearTimeout(timeout);
  }, [
    isCotizacionReadOnly,
    showItemFormModal,
    itemForm.tipo,
    itemForm.descripcion,
  ]);

  useEffect(() => {
    if (isCotizacionReadOnly) return;

    const fetchExternalSuggestions = async () => {
      try {
        const response = await getExternalItems(1);
        setExternalItemSuggestions(response.data as ItemForm[]);
      } catch (error) {
        console.warn("Error al cargar sugerencias de items externos:", error);
      }
    };

    fetchExternalSuggestions();
  }, [isCotizacionReadOnly]);

  useEffect(() => {
    if (isEditing || isCotizacionReadOnly) return;

    const storedItem = localStorage.getItem("itemToAdd");
    if (!storedItem) return;

    try {
      const parsedItem = JSON.parse(storedItem);
      const newItem = buildItemFromExternalSource(parsedItem);

      setItems((prev) => [...prev, { ...newItem, orden: prev.length + 1 }]);
      localStorage.removeItem("itemToAdd");
      showToast({
        title: "Item agregado",
        description: `Se agregó "${newItem.descripcion}" a la cotización.`,
        type: "success",
        duration: 3000,
      } as any);
    } catch (error) {
      console.error("Error al recuperar item externo para cotización:", error);
      localStorage.removeItem("itemToAdd");
      showToast({
        title: "No se pudo agregar el item",
        description: "El item externo preparado no tenía un formato válido.",
        type: "warning",
        duration: 4000,
      } as any);
    }
  }, [isEditing, isCotizacionReadOnly]);

  // Cargar cotización si es edición
  useEffect(() => {
    if (isModificationMode && currentModificacionId) {
      loadModificacion();
    } else if (isEditing && currentCotizacionId) {
      loadCotizacion();
    } else {
      setIsInitialLoad(false);
    }
  }, [
    isModificationMode,
    currentModificacionId,
    isEditing,
    currentCotizacionId,
  ]);

  // Cargar catálogo de monedas
  useEffect(() => {
    const fetchMonedas = async () => {
      try {
        setMonedasLoading(true);
        setMonedasError(false);

        const data = await getMonedas();

        if (!getMonedaId(data, "PEN") || !getMonedaId(data, "USD")) {
          throw new Error("Catálogo de monedas incompleto");
        }

        setMonedas(data);
      } catch (error) {
        setMonedasError(true);

        addNotification({
          title: "Error",
          description: "No se pudo cargar el catálogo de monedas.",
          message: "Error al cargar monedas",
          type: "error",
          duration: 4000,
        } as any);
      } finally {
        setMonedasLoading(false);
      }
    };

    fetchMonedas();
  }, []);

  //Cargar plataformas
  useEffect(() => {
    const fetchPlataformas = async () => {
      try {
        const data = await getPlataformas();

        setPlataformas(data);

        if (data.length > 0 && !plataformaId) {
          setPlataformaId(data[0].id);
        }
      } catch (error) {
        addNotification({
          title: "Error",
          description: "Error al cargar plataformas" + error,
          message: "Error al cargar plataformas",
          type: "error",
          duration: 4000,
        } as any);
      }
    };

    fetchPlataformas();
  }, []);

  //Cargar plantillas
  useEffect(() => {
    const fetchPlantillas = async () => {
      try {
        const data = await getPlantillas();

        setPlantillas(data);

        if (data.length > 0 && !plantillaId) {
          setPlantillaId(data[0].id);
        }
      } catch (error) {
        addNotification({
          title: "Error",
          description: "Error al cargar plantillas",
          message: "Error al cargar plantillas",
          type: "error",
          duration: 4000,
        } as any);
      }
    };

    fetchPlantillas();
  }, []);

  // ====== FUNCIONES API ======

  const loadCotizacion = async () => {
    if (!currentCotizacionId) return;
    try {
      setLoading(true);
      setSelectedVersion(null);
      const data = await getCotizacion(currentCotizacionId);
      setCotizacion(data);
      setLoadedCotizacionUpdatedAt(data.updated_at || null);
      setEstadoCotizacionId(Number(data.estado_cotizacion_id));
      setClienteId(Number(data.cliente_id));
      setPlantillaId(Number(data.plantilla_id));
      setPlataformaId(Number(data.plataforma_id));
      setFecha(getLocalDateString(data.fecha || data.created_at));
      setValidezDias(Number(data.validez_dias) || 30);
      setMonedaId(Number(data.moneda_id ?? data.moneda?.id ?? 0));
      setModoDistribucion(data.modo_distribucion);
      setTitulo(data.titulo);
      setFormaPago(data.forma_pago || "CRÉDITO 30 DÍAS");
      setAdelanto(Boolean(data.adelanto));
      setAdelantoPorcentaje(
        data.adelanto_porcentaje ? String(data.adelanto_porcentaje) : "",
      );
      setCuotaMensual(Boolean(data.cuota_mensual));
      setCuotaMensualMeses(Number(data.cuota_mensual_meses) || 12);
      setEntregaProvincia(Boolean(data.entrega_provincia));
      setEntregaDestino(data.entrega_destino || "");
      setEntregaMultidestino(Boolean(data.entrega_multidestino));
      setClienteContacto(data.cliente_contacto || data.cliente?.contacto || "");
      setDelegadoId(data.delegado_id || null);
      setDelegadoCotizacionId(
        data.delegado_cotizacion_id ??
          (data as any).delegadoCotizacionId ??
          null,
      );
      setItems(
        (data.items || []).map((item) => ({
          ...item,
          aplica_costos_adicionales: item.aplica_costos_adicionales ?? true,
        })),
      );
      setCostos(data.costosAdicionales || data.costos_adicionales || []);
      const historialData = data.historial || data.cotizacion_historial || [];
      setHistorial(historialData);
      if (Number(data.estado_cotizacion_id) === ESTADO_COTIZACION_APROBADA_ID) {
        setCargandoVersiones(true);
        try {
          const versionData = await getCotizacionVersiones(currentCotizacionId);
          setVersionesInfo(versionData);
          setVersionOrigenId(
            versionData.versiones.find(
              (version) =>
                Number(version.version_number) ===
                Number(versionData.version_vigente),
            )?.id ||
              versionData.versiones[versionData.versiones.length - 1]?.id ||
              null,
          );
        } catch (versionError) {
          console.warn(
            "No se pudo cargar versiones de la cotizacion",
            versionError,
          );
          setVersionesInfo(null);
          setVersionOrigenId(null);
        } finally {
          setCargandoVersiones(false);
        }
      } else {
        setVersionesInfo(null);
        setVersionOrigenId(null);
      }
      setLoading(false);

      if (historialData.length === 0) {
        try {
          const historialApi = await Promise.resolve([]).then(() =>
            getCotizacionHistorial(currentCotizacionId),
          );
          setHistorial(historialApi);
        } catch (historialError) {
          console.warn(
            "No se pudo cargar el historial de la cotización",
            historialError,
          );
        }
      }
    } catch (error) {
      addNotification({
        title: "Error",
        description: "Error al cargar cotizacion",
        message: "Error al cargar cotización",
        type: "error",
        duration: 4000,
      } as any);
      navigate("/cotizaciones");
    } finally {
      setLoading(false);
      setIsInitialLoad(false); // ← aquí se habilita la conversión para cambios manuales
    }
  };

  const loadModificacion = async () => {
    if (!currentModificacionId) return;

    try {
      setLoading(true);
      setSelectedVersion(null);
      const data = await getCotizacionModificacion(currentModificacionId);
      const baseCotizacion =
        data.cotizacion ||
        (data.original_version?.snapshot?.cotizacion as
          | Cotizacion
          | undefined) ||
        null;

      setModificacion(data);
      setCotizacion(baseCotizacion);
      setEstadoCotizacionId(ESTADO_COTIZACION_APROBADA_ID);
      setComentarioReenvioRevision(data.comentario_reenvio_revision || "");
      applyEditablePayload(data.propuesta, baseCotizacion);
      setHistorial(
        baseCotizacion?.historial || baseCotizacion?.cotizacion_historial || [],
      );

      try {
        const versionData = await getCotizacionVersiones(
          Number(data.cotizacion_id),
        );
        setVersionesInfo(versionData);
      } catch (versionError) {
        console.warn(
          "No se pudo cargar versiones de la cotizacion",
          versionError,
        );
        setVersionesInfo(null);
      }
    } catch (error: any) {
      showToast({
        title: "Error",
        description:
          error?.response?.data?.message || "No se pudo cargar la modificacion",
        type: "error",
        duration: 4000,
      } as any);
      navigate("/cotizaciones");
    } finally {
      setLoading(false);
      setIsInitialLoad(false);
    }
  };

  const handleEnviarRevision = async () => {
    const cotizacionId = cotizacion?.id || currentCotizacionId;
    if (!cotizacionId || !canSendCotizacionToReview || isSendingReview) return;

    if (itemsCalculados.length === 0) {
      showToast({
        title: "Datos incompletos",
        description:
          "Agregue al menos un ítem antes de enviar la cotización a aprobación",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    if (costos.length === 0) {
      const continuar = window.confirm(
        "La cotizacion no tiene costos adicionales. Revisa si corresponde agregar costos antes de enviarla a aprobacion. Deseas continuar de todos modos?",
      );

      if (!continuar) return;
    }

    if (entregaMultidestino) {
      const hayItemsSinDestino = items.some((item) =>
        item.destinos_entrega?.length
          ? item.destinos_entrega.some(
              (destino) => !destino.destino_entrega?.trim(),
            )
          : !item.destino_entrega?.trim(),
      );
      const destinosItems = new Set(
        items.flatMap((item) =>
          item.destinos_entrega?.length
            ? item.destinos_entrega.map(
                (destino) =>
                  destino.destino_entrega?.trim() || "Lima Metropolitana",
              )
            : [item.destino_entrega?.trim() || "Lima Metropolitana"],
        ),
      );
      const destinosConCostos = new Set(
        costos.map(
          (costo) => costo.destino_entrega?.trim() || "Lima Metropolitana",
        ),
      );
      const destinosSinCostos = Array.from(destinosItems).filter(
        (destino) => !destinosConCostos.has(destino),
      );

      if (hayItemsSinDestino) {
        showToast({
          title: "Destino asumido",
          description:
            "Hay items sin destino asignado. Se asumiran como Lima Metropolitana; asigna su destino y costo adicional si corresponde.",
          type: "warning",
          duration: 5000,
        } as any);
      }

      if (destinosSinCostos.length > 0) {
        showToast({
          title: "Costos por destino",
          description: `Hay destinos sin costos adicionales: ${destinosSinCostos.join(", ")}.`,
          type: "warning",
          duration: 5000,
        } as any);
      }
    }

    setIsSendingReview(true);
    try {
      if (!isModificationMode && !isCotizacionReadOnly && currentCotizacionId) {
        const updated = await updateCotizacion(
          currentCotizacionId,
          buildCotizacionPayload(),
        );
        setCotizacion(updated);
        setLoadedCotizacionUpdatedAt(updated.updated_at || null);
      }

      const data = await enviarCotizacionRevision(
        cotizacionId,
        comentarioReenvioRevision,
      );
      const historialApi = await getCotizacionHistorial(cotizacionId);

      setCotizacion(data);
      setEstadoCotizacionId(Number(data.estado_cotizacion_id || 2));
      setDelegadoId(data.delegado_id || null);
      setDelegadoCotizacionId(
        data.delegado_cotizacion_id ??
          (data as any).delegadoCotizacionId ??
          null,
      );
      setHistorial(historialApi);
      setComentarioReenvioRevision("");

      showToast({
        title: "Cotización enviada",
        description: "La cotización fue enviada para aprobación.",
        message: "Cotización enviada para aprobación",
        type: "success",
        duration: 4000,
      } as any);
    } catch (error: any) {
      showToast({
        title: "Error",
        description:
          error?.response?.data?.message ||
          "No se pudo enviar la cotización a aprobación",
        message:
          error?.response?.data?.message ||
          "No se pudo enviar la cotización a aprobación",
        type: "error",
        duration: 4000,
      } as any);
    } finally {
      setIsSendingReview(false);
    }
  };

  const handleCancelarRevision = async () => {
    const cotizacionId = cotizacion?.id || currentCotizacionId;
    if (!cotizacionId || !canCancelCotizacionReview || isCancelling) return;

    if (
      !window.confirm(
        "La cotizacion volvera a Borrador y dejara de estar pendiente de aprobacion. Deseas continuar?",
      )
    ) {
      return;
    }

    const motivo = window.prompt("Motivo de la cancelacion (opcional):") || "";
    setIsCancelling(true);
    try {
      const data = await cancelarRevisionCotizacion(cotizacionId, motivo);
      setCotizacion(data);
      setEstadoCotizacionId(Number(data.estado_cotizacion_id || 1));
      setHistorial(await getCotizacionHistorial(cotizacionId));
      showToast({
        title: "Envio cancelado",
        description: "La cotizacion volvio a Borrador.",
        type: "success",
        duration: 4000,
      } as any);
    } catch (error: any) {
      showToast({
        title: "No se pudo cancelar",
        description:
          error?.response?.data?.message ||
          "La cotizacion ya no esta en revision.",
        type: "error",
        duration: 5000,
      } as any);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleAprobarCotizacion = async () => {
    const cotizacionId = cotizacion?.id || currentCotizacionId;
    if (!cotizacionId) return;
    if (isApproving || isRejecting) return; // Prevenir doble click y acciones cruzadas

    if (!canReviewCotizacion) {
      showToast({
        title: "Error",
        description:
          "Solo SUPERADMIN o el delegado de aprobación puede aprobar esta cotización",
        message:
          "Solo SUPERADMIN o el delegado de aprobación puede aprobar esta cotización",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    setIsApproving(true);
    await new Promise((r) => setTimeout(r, 0)); // 🔥 fuerza un re-render antes del await pesado
    try {
      const data = await aprobarCotizacion(cotizacionId);
      const approverName = user?.name || "Superadministrador";
      const targetUserId = cotizacion?.user?.id || cotizacion?.user_id;
      const cotizacionNumero =
        data.numero || cotizacion?.numero || `#${cotizacionId}`;
      const approverId = user?.id ? Number(user.id) : null;

      showToast({
        title: "Cotización aprobada",
        description: `La cotizacion ${cotizacionNumero} fue aprobada por ${approverName}`,
        type: "success",
        icon: "CheckCircle",
        route: `/cotizaciones/${cotizacionId}/view`,
      } as any);

      if (targetUserId && Number(targetUserId) !== approverId) {
        addNotification({
          title: "Tu cotización fue aprobada",
          description: `La cotizacion ${cotizacionNumero} fue aprobada por ${approverName}`,
          type: "success",
          icon: "CheckCircle",
          route: `/cotizaciones/${cotizacionId}/view`,
          targetUserId,
        } as any);
      }

      if (await navigateAfterReview()) {
        return;
      }

      const historialApi = await getCotizacionHistorial(cotizacionId);

      setEstadoCotizacionId(
        Number(data.estado_cotizacion_id || ESTADO_COTIZACION_APROBADA_ID),
      );
      setCotizacion(data);
      setHistorial(historialApi);
    } catch (error: any) {
      showToast({
        title: "Error al aprobar la cotización",
        description:
          error?.response?.data?.message || "Error al aprobar la cotización",
        type: "error",
        duration: 4000,
      } as any);
    } finally {
      setIsApproving(false);
    }
  };

  const handleRechazarCotizacion = async () => {
    const cotizacionId = cotizacion?.id || currentCotizacionId;
    if (!cotizacionId) return;
    if (isRejecting || isApproving) return; // Prevenir doble click y acciones cruzadas

    const comentario = comentarioRechazo.trim();

    if (!comentario) {
      showToast({
        title: "Comentario requerido",
        description: "Ingresa un comentario para rechazar",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    setIsRejecting(true);
    if (!canReviewCotizacion) {
      showToast({
        title: "Error",
        description:
          "Solo SUPERADMIN o el delegado de aprobación puede rechazar esta cotización",
        type: "warning",
        duration: 4000,
      } as any);
      setIsRejecting(false);
      return;
    }
    try {
      const data = await rechazarCotizacion(cotizacionId, comentario);

      setShowRechazoModal(false);
      setComentarioRechazo("");

      const approverName = user?.name || "Superadministrador";
      const targetUserId = cotizacion?.user?.id || cotizacion?.user_id;
      const cotizacionNumero =
        data.numero || cotizacion?.numero || `#${cotizacionId}`;
      const approverId = user?.id ? Number(user.id) : null;

      showToast({
        title: "Cotización rechazada",
        description: `La cotizacion ${cotizacionNumero} fue rechazada por ${approverName}`,
        type: "warning",
        icon: "MessageCircle",
        route: `/cotizaciones/${cotizacionId}/view`,
      } as any);

      if (targetUserId && Number(targetUserId) !== approverId) {
        addNotification({
          title: "Tu cotización fue rechazada",
          description: `La cotizacion ${cotizacionNumero} fue rechazada por ${approverName}`,
          type: "warning",
          icon: "MessageCircle",
          route: `/cotizaciones/${cotizacionId}/view`,
          targetUserId,
        } as any);
      }

      if (await navigateAfterReview()) {
        return;
      }

      const historialApi = await getCotizacionHistorial(cotizacionId);

      setEstadoCotizacionId(Number(data.estado_cotizacion_id || 5));
      setCotizacion(data);
      setHistorial(historialApi);
    } catch (error: any) {
      showToast({
        title: "Error al rechazar la cotización",
        description:
          error?.response?.data?.message || "Error al rechazar la cotización",
        type: "error",
        duration: 4000,
      } as any);
    } finally {
      setIsRejecting(false);
    }
  };

  const handleSolicitarModificacion = async () => {
    const cotizacionId = cotizacion?.id || currentCotizacionId;
    const motivo = motivoModificacion.trim();

    if (!cotizacionId || !canRequestModificacion || solicitandoModificacion)
      return;

    if (!versionOrigenId) {
      showToast({
        title: "Selecciona una version",
        description:
          "Debes elegir la version que servira como base de la modificacion.",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    if (!motivo) {
      showToast({
        title: "Motivo requerido",
        description: "Ingresa el motivo de la modificacion.",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    setSolicitandoModificacion(true);
    try {
      const nuevaModificacion = await solicitarModificacionCotizacion(
        cotizacionId,
        motivo,
        versionOrigenId,
      );
      setShowSolicitudModificacionModal(false);
      setMotivoModificacion("");
      showToast({
        title: "Modificacion creada",
        description:
          "Se creo una propuesta editable para esta cotizacion aprobada.",
        type: "success",
        duration: 4000,
      } as any);
      navigate(`/cotizaciones/modificaciones/${nuevaModificacion.id}/edit`);
    } catch (error: any) {
      showToast({
        title: "Error al solicitar modificacion",
        description:
          error?.response?.data?.message ||
          "No se pudo solicitar la modificacion.",
        type: "error",
        duration: 5000,
      } as any);
    } finally {
      setSolicitandoModificacion(false);
    }
  };

  const handleEnviarModificacionRevision = async () => {
    if (!currentModificacionId || !canEditModificacion || isSendingReview)
      return;

    setIsSendingReview(true);
    try {
      const payload = buildCotizacionPayload();
      await updateCotizacionModificacion(currentModificacionId, payload);
      const response = await enviarModificacionRevision(
        currentModificacionId,
        comentarioReenvioRevision,
      );
      const updated = response.modificacion;
      const autoaprobada =
        response.message?.toLowerCase().includes("automatic") ?? false;
      setComentarioReenvioRevision("");
      setModificacion(updated);
      showToast({
        title: autoaprobada
          ? "Modificacion autoaprobada"
          : "Modificacion enviada",
        description: autoaprobada
          ? "La propuesta fue aprobada automaticamente porque no altera montos."
          : "La propuesta fue enviada para revision.",
        type: "success",
        duration: 4000,
      } as any);
      navigate(`/cotizaciones/${updated.cotizacion_id}/view`);
    } catch (error: any) {
      showToast({
        title: "Error",
        description:
          error?.response?.data?.message ||
          "No se pudo enviar la modificacion a revision.",
        type: "error",
        duration: 4000,
      } as any);
    } finally {
      setIsSendingReview(false);
    }
  };

  const handleCancelarModificacion = async () => {
    if (!currentModificacionId || !canCancelModificacion || isCancelling)
      return;

    if (
      !window.confirm(
        "Se cancelara solo esta modificacion. La cotizacion y su version vigente quedaran intactas. Deseas continuar?",
      )
    ) {
      return;
    }

    const motivo = window.prompt("Motivo de la cancelacion (opcional):") || "";
    setIsCancelling(true);
    try {
      await cancelarModificacionCotizacion(currentModificacionId, motivo);
      showToast({
        title: "Modificacion cancelada",
        description: "La version vigente de la cotizacion se mantuvo intacta.",
        type: "success",
        duration: 4000,
      } as any);
      navigate(
        `/cotizaciones/${modificacion?.cotizacion_id || currentCotizacionId}/view`,
      );
    } catch (error: any) {
      showToast({
        title: "No se pudo cancelar",
        description:
          error?.response?.data?.message ||
          "La modificacion ya no esta pendiente.",
        type: "error",
        duration: 5000,
      } as any);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleAprobarModificacion = async () => {
    if (!currentModificacionId || !canReviewModificacion || isApproving) return;

    setIsApproving(true);
    try {
      const data = await aprobarModificacionCotizacion(
        currentModificacionId,
        comentarioRevisionModificacion.trim() || undefined,
      );
      showToast({
        title: "Modificacion aprobada",
        description: `Se aplico la propuesta como ${data.version?.numero_version || "nueva version"}.`,
        type: "success",
        duration: 4000,
      } as any);
      if (!(await navigateAfterReview())) {
        navigate(`/cotizaciones/${data.cotizacion.id}/view`);
      }
    } catch (error: any) {
      showToast({
        title: "Error al aprobar modificacion",
        description:
          error?.response?.data?.message ||
          "No se pudo aprobar la modificacion.",
        type: "error",
        duration: 5000,
      } as any);
    } finally {
      setIsApproving(false);
    }
  };

  const handleRechazarModificacion = async () => {
    if (!currentModificacionId || !canReviewModificacion || isRejecting) return;

    const comentario = comentarioRevisionModificacion.trim();
    if (!comentario) {
      showToast({
        title: "Comentario requerido",
        description: "Ingresa un comentario para rechazar la modificacion.",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    setIsRejecting(true);
    try {
      const updated = await rechazarModificacionCotizacion(
        currentModificacionId,
        comentario,
      );
      showToast({
        title: "Modificacion rechazada",
        description: "La cotizacion aprobada se mantiene sin cambios.",
        type: "warning",
        duration: 4000,
      } as any);
      if (!(await navigateAfterReview())) {
        navigate(`/cotizaciones/${updated.cotizacion_id}/view`);
      }
    } catch (error: any) {
      showToast({
        title: "Error al rechazar modificacion",
        description:
          error?.response?.data?.message ||
          "No se pudo rechazar la modificacion.",
        type: "error",
        duration: 5000,
      } as any);
    } finally {
      setIsRejecting(false);
    }
  };

  const handleAsignarDelegado = async () => {
    if (!currentCotizacionId) return;
    if (!delegadoSelectionId) {
      showToast({
        title: "Selecciona un delegado",
        description: "Selecciona un delegado antes de guardar",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    try {
      setSaving(true);
      const payload = buildCotizacionPayload(estadoCotizacionId);
      const data = await updateCotizacion(currentCotizacionId, {
        ...payload,
        delegado_id: delegadoSelectionId,
      });

      setCotizacion(data);
      setDelegadoId(data.delegado_id || delegadoSelectionId);
      setShowDelegacionModal(false);
      showToast({
        title: "Delegado asignado correctamente",
        description: "El delegado ha sido asignado exitosamente.",
        type: "success",
      });
      // Volver a la lista de cotizaciones después de delegar
      navigate("/cotizaciones");
    } catch (error: any) {
      showToast({
        title: "Error al asignar delegado",
        description:
          error?.response?.data?.message || "Error al asignar delegado",
        type: "warning",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelegarEdicionCotizacion = async () => {
    if (!currentCotizacionId && !isModificationMode) return;
    if (!canDelegateCotizacionEdit) {
      showToast({
        title: "Acción no permitida",
        description:
          "Solo el creador puede delegar la edición de esta cotización",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }
    if (!delegadoCotizacionSelectionId) {
      showToast({
        title: "Selecciona un delegado",
        description: "Selecciona un usuario de ventas para delegar la edición",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }

    if (isModificationMode) {
      setDelegadoCotizacionId(delegadoCotizacionSelectionId);
      setShowDelegacionEdicionModal(false);
      showToast({
        title: "Edicion delegada en borrador",
        description:
          "Guarda el borrador para que el delegado pueda continuar la modificacion.",
        type: "success",
        duration: 4000,
      } as any);
      return;
    }

    if (!currentCotizacionId) return;

    try {
      setSaving(true);
      const payload = buildCotizacionPayload(estadoCotizacionId);
      const data = await updateCotizacion(currentCotizacionId, {
        ...payload,
        delegado_cotizacion_id: delegadoCotizacionSelectionId,
      });
      setCotizacion(data);
      setDelegadoCotizacionId(
        data.delegado_cotizacion_id ??
          (data as any).delegadoCotizacionId ??
          delegadoCotizacionSelectionId,
      );
      setShowDelegacionEdicionModal(false);
      showToast({
        title: "Edición delegada",
        description:
          "La cotización fue delegada para que otro usuario de ventas pueda terminarla.",
        type: "success",
      });
    } catch (error: any) {
      showToast({
        title: "Error al delegar edición",
        description:
          error?.response?.data?.message ||
          "Error al delegar la edición de la cotización",
        type: "warning",
        duration: 4000,
      } as any);
    } finally {
      setSaving(false);
    }
  };

  const getGananciaGuardable = (
    ganancia: number | string | null | undefined,
  ) => {
    const valor = Number(ganancia || 0);
    const tipoCambio = tipoCambioSolesADolar || 1;

    return Number(
      (currentMonedaCodigo === "USD" ? valor * tipoCambio : valor).toFixed(2),
    );
  };

  const toMoneyValue = (value: number | string | null | undefined) =>
    Number(Number(value || 0).toFixed(2));

  const getCotizacionSaveErrorMessage = (error: any) => {
    const status = error?.response?.status;
    const data = error?.response?.data;
    const backendMessage = data?.message;
    if (status === 409) {
      return (
        backendMessage ||
        "Esta cotizacion fue modificada por otro usuario mientras la editabas. Recarga la cotizacion antes de volver a guardar."
      );
    }

    const validationErrors =
      data?.errors && typeof data.errors === "object"
        ? Object.values(data.errors).flat().filter(Boolean).map(String)
        : [];

    if (validationErrors.length > 0) {
      const visibleErrors = validationErrors.slice(0, 3).join(" ");
      return `${visibleErrors}${validationErrors.length > 3 ? " Revise los demás campos marcados por el backend." : ""}`;
    }

    if (status === 413) {
      return "El archivo o una imagen es demasiado pesada. Revisa las imágenes de los ítems e intenta nuevamente.";
    }

    if (status === 409) {
      return (
        backendMessage ||
        "Esta cotizacion fue modificada por otro usuario mientras la editabas. Recarga la cotizacion antes de volver a guardar."
      );
    }

    if (status === 422) {
      return (
        backendMessage ||
        "Hay datos inválidos en la cotización. Revisa los ítems, proveedores, precios e imágenes."
      );
    }

    if (backendMessage) {
      return backendMessage;
    }

    if (error?.request && !error?.response) {
      return "No hubo respuesta del servidor. Revisa tu conexión o intenta nuevamente en unos segundos.";
    }

    return "No se pudo guardar la cotización. Revisa las imágenes de los ítems y vuelve a intentarlo.";
  };

  const buildCotizacionPayload = (estadoId = estadoCotizacionId) => {
    const requestedEstadoId = Number(estadoId);
    const estadoGuardable =
      !canChangeReviewEstado && [3, 4, 5, 6].includes(requestedEstadoId)
        ? Number(cotizacion?.estado_cotizacion_id || 2)
        : requestedEstadoId;

    // NO enviar cotizacion_id en items - el backend lo asigna automáticamente del URL
    const itemsLimpios = itemsCalculados.map(({ cotizacion_id, ...item }) => {
      const proveedores =
        item.tipo === "externo" ? normalizeItemProveedores(item) : [];
      const primaryProveedor = getPrimaryProveedor(proveedores);

      return {
        ...item,
        ...primaryProveedor,
        proveedores,
        destino_entrega: item.destino_entrega || "",
        costo_unitario: toMoneyValue(item.costo_unitario),
        precio_venta: toMoneyValue(item.precio_venta),
        costo_total: toMoneyValue(item.costo_total),
        subtotal: toMoneyValue(item.subtotal),
        ganancia: getGananciaGuardable(item.ganancia),
        aplica_costos_adicionales: item.aplica_costos_adicionales ?? true,
      };
    });
    const clienteContactoValue = clienteContacto.trim();
    const adelantoPorcentajeValue = Number(adelantoPorcentaje);

    if (
      adelanto &&
      (!Number.isFinite(adelantoPorcentajeValue) ||
        adelantoPorcentajeValue <= 0 ||
        adelantoPorcentajeValue >= 100)
    ) {
      showToast({
        title: "Porcentaje de adelanto inválido",
        description: "Ingresa un porcentaje mayor a 0 y menor a 100.",
        type: "warning",
      });
      return;
    }

    const payload: any = {
      id: currentCotizacionId ?? modificacion?.cotizacion_id,
      cliente_id: clienteId ?? 0,
      plantilla_id: plantillaId,
      plataforma_id: plataformaId,
      moneda_id: currentMonedaId,
      modo_distribucion: modoDistribucion,
      fecha: fecha || getLocalDateString(),
      titulo: titulo,
      forma_pago: formaPago,
      adelanto: adelanto,
      adelanto_porcentaje: adelanto ? adelantoPorcentajeValue : null,
      cuota_mensual: cuotaMensual,
      // La columna es NOT NULL: cuando no hay cuota, conservamos un valor neutro.
      cuota_mensual_meses: Math.max(1, Number(cuotaMensualMeses) || 12),
      entrega_provincia: entregaProvincia,
      entrega_destino: entregaProvincia ? entregaDestino.trim() : "",
      entrega_multidestino: entregaMultidestino,
      cliente_contacto: clienteContactoValue,
      tipo_cambio_soles_a_usd: tipoCambioSolesADolar,
      tipo_cambio_usd_a_soles: tipoCambioDolarASoles,
      validez_dias: Number(validezDias) || 30,
      estado_cotizacion_id: estadoGuardable,
      subtotal: toMoneyValue(resumen.subtotal),
      igv: toMoneyValue(resumen.igv),
      total: toMoneyValue(resumen.total),
      total_gasto: toMoneyValue(resumen.costoCompraTotal),
      ganancia: getGananciaGuardable(resumen.ganancia),
      items: itemsLimpios,
      costos,
      costos_adicionales: costos,
    };

    // Toda cotización nueva debe conservar el vínculo con su oportunidad.
    if (!isEditing && !isModificationMode && hasOpportunityContext) {
      payload.oportunidad_id = Number(opportunityContext.id);
    }

    // Incluir delegado_id solo si el usuario es SUPERADMIN
    if (user?.role === "SUPERADMIN" && delegadoId) {
      payload.delegado_id = delegadoId;
    }

    if (delegadoCotizacionId) {
      payload.delegado_cotizacion_id = delegadoCotizacionId;
    }

    if (
      !isModificationMode &&
      isEditing &&
      currentCotizacionId &&
      loadedCotizacionUpdatedAt
    ) {
      payload.last_known_updated_at = loadedCotizacionUpdatedAt;
    }

    return payload;
  };

  const saveConflictDraft = (payload: any) => {
    const draft: CotizacionLocalDraft = {
      version: COTIZACION_DRAFT_VERSION,
      savedAt: new Date().toISOString(),
      payload,
      reason: "conflict",
    };

    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      setAvailableDraft(draft);
      setConflictDraftNeedsReload(true);
      setShowDraftModal(true);
      baselineDraftRef.current = JSON.stringify(payload);
      lastSavedDraftRef.current = JSON.stringify(payload);
    } catch (error) {
      console.warn(
        "No se pudo guardar el borrador local tras conflicto de cotizacion",
        error,
      );
    }
  };

  const handleSaveCotizacion = async () => {
    if (isCotizacionReadOnly) return;
    if (saving) return;

    if (!isEditing && !isModificationMode && !hasOpportunityContext) {
      showToast({
        title: "Oportunidad obligatoria",
        description:
          "Selecciona o registra una oportunidad antes de crear la cotización.",
        type: "warning",
        duration: 5000,
      } as any);
      return;
    }

    if (!clienteId || !plantillaId) {
      showToast({
        title: "Datos incompletos",
        description: "Seleccione cliente y plantilla",
        type: "warning",
      });
      return;
    }

    if (!titulo.trim()) {
      showToast({
        title: "Datos incompletos",
        description: "Ingrese un título para la cotización",
        type: "warning",
      });
      return;
    }

    if (items.length === 0) {
      showToast({
        title: "Datos incompletos",
        description: "Agregue al menos un ítem antes de guardar la cotización",
        type: "warning",
      });
      return;
    }

    const shouldSendRejectedToReview =
      isEditing &&
      currentCotizacionId &&
      currentEstadoCotizacionId === 5 &&
      canEditCotizacion;
    const payload = buildCotizacionPayload();

    if (shouldSendRejectedToReview && comentarioReenvioRevision.trim()) {
      payload.comentario = comentarioReenvioRevision.trim();
    }

    setSaving(true);
    try {
      let postSavePath = "/cotizaciones";

      if (isModificationMode && currentModificacionId) {
        const updated = await updateCotizacionModificacion(
          currentModificacionId,
          payload,
          isModificacionRechazadaEditable
            ? comentarioReenvioRevision
            : undefined,
        );
        setModificacion(updated);
        if (Array.isArray(updated.propuesta?.items)) {
          setItems(normalizeEditableItems(updated.propuesta.items));
        }
        if (isModificacionRechazadaEditable) {
          setComentarioReenvioRevision("");
        }
        showToast({
          title:
            modificacion?.estado === "en_revision"
              ? "Cambios guardados"
              : "Borrador guardado",
          description:
            modificacion?.estado === "en_revision"
              ? "La propuesta en revision fue actualizada correctamente."
              : "La propuesta fue guardada como borrador. Puedes enviarla a revision cuando este lista.",
          message:
            modificacion?.estado === "en_revision"
              ? "Cambios guardados"
              : "Borrador guardado",
          type: "success",
          duration: 4000,
        } as any);
        postSavePath = `/cotizaciones/modificaciones/${updated.id}/edit`;
      } else if (isEditing && currentCotizacionId) {
        // Actualizar
        const updated = await updateCotizacion(currentCotizacionId, payload);
        const finalCotizacion = shouldSendRejectedToReview
          ? await enviarCotizacionRevision(
              currentCotizacionId,
              comentarioReenvioRevision,
            )
          : updated;
        const historialApi = shouldSendRejectedToReview
          ? await getCotizacionHistorial(currentCotizacionId)
          : null;

        // sincronizar estado local con respuesta del servidor
        setCotizacion(finalCotizacion);
        setLoadedCotizacionUpdatedAt(finalCotizacion.updated_at || null);
        setEstadoCotizacionId(
          Number(finalCotizacion.estado_cotizacion_id || estadoCotizacionId),
        );
        setDelegadoId(finalCotizacion.delegado_id || null);
        setDelegadoCotizacionId(
          finalCotizacion.delegado_cotizacion_id ??
            (finalCotizacion as any).delegadoCotizacionId ??
            null,
        );
        if (historialApi) {
          setHistorial(historialApi);
        }
        if (shouldSendRejectedToReview) {
          setComentarioReenvioRevision("");
        }
        showToast({
          title: shouldSendRejectedToReview
            ? "Cotización enviada"
            : "Cotización actualizada",
          description: shouldSendRejectedToReview
            ? "La cotización fue corregida y enviada nuevamente a aprobación."
            : "La cotización ha sido actualizada exitosamente.",
          message: shouldSendRejectedToReview
            ? "Cotización enviada"
            : "Cotización actualizada",
          type: "success",
          duration: 4000,
        } as any);
      } else {
        // Crear
        const newCotizacion = await createCotizacion(payload);
        if (hasOpportunityContext) {
          const newCotizacionData = newCotizacion as any;
          await addCotizacionRelacionada(
            opportunityContext.id,
            user?.name || user?.email || "Usuario",
            {
              cotizacion_id: Number(newCotizacion.id),
              numero: newCotizacion.numero,
              estado:
                newCotizacionData.estadoCotizacion?.nombre ||
                newCotizacionData.estado_cotizacion?.nombre ||
                "borrador",
              monto: Number(newCotizacion.total || 0),
              moneda:
                newCotizacionData.moneda?.codigo ||
                newCotizacionData.codigo_moneda,
              origen: "generada",
            },
          );
          postSavePath = "/seguimiento-licitaciones";
        }
        showToast({
          title: "Cotización creada",
          description:
            "La cotización fue guardada correctamente como borrador.",
          type: "success",
          duration: 4000,
        } as any);
        setCotizacion(newCotizacion);
        setLoadedCotizacionUpdatedAt(newCotizacion.updated_at || null);
      }
      clearLocalDraft();
      markCurrentStateAsSaved();
      allowProgrammaticNavigation();
      navigate(postSavePath);
    } catch (error: any) {
      console.error("Error al guardar cotización:", error);
      if (error?.response?.status === 409) {
        saveConflictDraft(payload);
      }
      showToast({
        title: "Error al guardar cotización",
        description: getCotizacionSaveErrorMessage(error),
        type: "error",
        duration: 6000,
      } as any);
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = async () => {
    if (isCotizacionReadOnly) return;

    if (!itemForm.descripcion || itemForm.cantidad <= 0) {
      addNotification({
        message: "Completa los datos del item",
        type: "warning",
        duration: 4000,
      } as any);

      return;
    }
    const destinosItem = entregaMultidestino
      ? (itemForm.destinos_entrega || []).filter(
          (destino) =>
            destino.destino_entrega?.trim() &&
            Number(destino.cantidad || 0) > 0,
        )
      : [];
    const cantidadDestinos = destinosItem.reduce(
      (acc, destino) => acc + Number(destino.cantidad || 0),
      0,
    );
    if (
      entregaMultidestino &&
      destinosItem.length > 0 &&
      cantidadDestinos !== Number(itemForm.cantidad || 0)
    ) {
      addNotification({
        message: `La suma de cantidades por destino (${cantidadDestinos}) debe coincidir con la cantidad del item (${itemForm.cantidad}).`,
        type: "warning",
        duration: 5000,
      } as any);
      return;
    }
    const proveedores =
      itemForm.tipo === "externo" ? normalizeItemProveedores(itemForm) : [];
    const primaryProveedor = getPrimaryProveedor(proveedores);

    // ===== NUEVO ITEM =====
    const nuevoItem: any = {
      id: Date.now(),
      descripcion: itemForm.descripcion,

      cantidad: Number(itemForm.cantidad),

      costo_base: Number(itemForm.costo_base),

      margen: Number(itemForm.margen),

      nota: itemForm.nota,

      marca: itemForm.marca,
      modelo: itemForm.modelo,

      codigo: itemForm.codigo,

      unidad_medida: itemForm.unidad_medida,

      disponibilidad_tipo: itemForm.disponibilidad_tipo,

      disponibilidad_dias: itemForm.disponibilidad_dias,

      garantia_meses: itemForm.garantia_meses,

      producto_externo_id:
        itemForm.tipo === "externo" ? itemForm.producto_externo_id : undefined,

      proveedor: primaryProveedor.proveedor,

      link_proveedor: primaryProveedor.link_proveedor,
      proveedores,

      tipo: itemForm.tipo,
      aplica_costos_adicionales: itemForm.aplica_costos_adicionales ?? true,
      destino_entrega: itemForm.destino_entrega || "",
      destinos_entrega: destinosItem,

      stock: 0,

      imagen: itemForm.imagen || null,
      imagen_url: itemForm.imagen_url,
      imagen_path: itemForm.imagen_path,
      importacion_calculo: itemForm.importacion_calculo ?? null,
    };

    // ===== AGREGAR AL STATE =====
    setItems((prev) => [...prev, nuevoItem]);

    setEditingItem(null);
    setEditingItemId(null);

    // ===== UI =====
    setShowItemFormModal(false);

    resetItemForm();

    addNotification({
      message: "Item agregado",
      type: "success",
      duration: 4000,
    } as any);
  };

  const handleUpdateItem = () => {
    if (isCotizacionReadOnly) return;

    if (!editingItemId) return;

    if (!itemForm.descripcion || itemForm.cantidad <= 0) {
      addNotification({
        message: "Completa los datos del item",
        type: "warning",
        duration: 4000,
      } as any);
      return;
    }
    const destinosItem = entregaMultidestino
      ? (itemForm.destinos_entrega || []).filter(
          (destino) =>
            destino.destino_entrega?.trim() &&
            Number(destino.cantidad || 0) > 0,
        )
      : [];
    const cantidadDestinos = destinosItem.reduce(
      (acc, destino) => acc + Number(destino.cantidad || 0),
      0,
    );
    if (
      entregaMultidestino &&
      destinosItem.length > 0 &&
      cantidadDestinos !== Number(itemForm.cantidad || 0)
    ) {
      addNotification({
        message: `La suma de cantidades por destino (${cantidadDestinos}) debe coincidir con la cantidad del item (${itemForm.cantidad}).`,
        type: "warning",
        duration: 5000,
      } as any);
      return;
    }

    const proveedores =
      itemForm.tipo === "externo" ? normalizeItemProveedores(itemForm) : [];
    const primaryProveedor = getPrimaryProveedor(proveedores);

    setItems((prev) =>
      prev.map((item) =>
        item.id === editingItemId
          ? {
              ...item,
              descripcion: itemForm.descripcion,
              cantidad: Number(itemForm.cantidad),
              costo_base: Number(itemForm.costo_base),
              margen: Number(itemForm.margen),
              nota: itemForm.nota,
              marca: itemForm.marca,
              modelo: itemForm.modelo,
              codigo: itemForm.codigo,
              unidad_medida: itemForm.unidad_medida ?? "UND",
              disponibilidad_tipo: itemForm.disponibilidad_tipo,
              disponibilidad_dias: itemForm.disponibilidad_dias,
              garantia_meses: itemForm.garantia_meses ?? 12,
              producto_externo_id:
                itemForm.tipo === "externo"
                  ? itemForm.producto_externo_id
                  : undefined,
              proveedor: primaryProveedor.proveedor,
              link_proveedor: primaryProveedor.link_proveedor,
              proveedores,
              aplica_costos_adicionales:
                itemForm.aplica_costos_adicionales ?? true,
              destino_entrega: itemForm.destino_entrega || "",
              destinos_entrega: destinosItem,
              stock: 0,
              imagen: itemForm.imagen || "",
              imagen_url: itemForm.imagen_url,
              imagen_path: itemForm.imagen_path,
              imagen_eliminada: itemForm.imagen_eliminada ?? false,
              importacion_calculo: itemForm.importacion_calculo ?? null,
            }
          : item,
      ),
    );
    setShowItemFormModal(false);

    setEditingItem(null);

    setEditingItemId(null);

    resetItemForm();

    addNotification({
      message: "Item actualizado",
      type: "success",
      duration: 4000,
    } as any);
  };

  const handleDeleteItem = async (itemId: number) => {
    if (isCotizacionReadOnly) return;

    if (!confirm("¿Eliminar item?")) return;

    try {
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      addNotification({
        message: "Item eliminado",
        type: "success",
        duration: 4000,
      } as any);
    } catch (error: any) {
      addNotification({
        message: error?.response?.data?.message || "Error al eliminar item",
        type: "error",
        duration: 4000,
      } as any);
    }
  };

  const handleDeleteItems = (itemIds: number[]) => {
    if (isCotizacionReadOnly || itemIds.length === 0) return;
    if (!confirm(`Eliminar ${itemIds.length} items?`)) return;

    setItems((prev) =>
      prev.filter((item) => !itemIds.includes(Number(item.id))),
    );
    addNotification({
      message: `${itemIds.length} items eliminados`,
      type: "success",
      duration: 4000,
    } as any);
  };

  const handleApplyDestinoMarginToAll = (
    destinoEntrega: string,
    margen: number,
    sourceItemId?: number,
  ) => {
    const destinoKey = destinoEntrega.trim().toLowerCase();
    if (!destinoKey) return;

    setItems((prev) =>
      prev.map((item) => {
        if (
          Number(item.id) === Number(sourceItemId) ||
          !item.destinos_entrega?.length
        )
          return item;

        let changed = false;
        const destinosActualizados = item.destinos_entrega.map((destino) => {
          if (
            (destino.destino_entrega || "").trim().toLowerCase() !== destinoKey
          )
            return destino;
          changed = true;
          return { ...destino, margen };
        });

        return changed
          ? { ...item, destinos_entrega: destinosActualizados }
          : item;
      }),
    );
  };

  // 🆕 CONTROL DE EXPORTACIÓN
  const handleToggleAplicaCostosAdicionales = (
    itemId: number,
    checked: boolean,
  ) => {
    if (isCotizacionReadOnly || modoDistribucion === "POR_CANTIDAD") return;

    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, aplica_costos_adicionales: checked }
          : item,
      ),
    );
  };

  const handleReorderItems = async (orderedItems: CotizacionItem[]) => {
    if (isCotizacionReadOnly) return;

    const nextItems = orderedItems.map((item, index) => ({
      ...item,
      orden: index + 1,
    }));
    const previousItems = items;
    setItems(nextItems);

    const canPersistOrder =
      !isModificationMode &&
      Boolean(currentCotizacionId) &&
      nextItems.every(
        (item) => Number(item.cotizacion_id) === Number(currentCotizacionId),
      );

    if (!canPersistOrder || !currentCotizacionId) {
      return;
    }

    try {
      const persistedItems = await reorderCotizacionItems(
        Number(currentCotizacionId),
        nextItems.map((item) => Number(item.id)),
      );

      if (persistedItems.length > 0) {
        setItems((currentItems) =>
          persistedItems.map((persistedItem) => ({
            ...currentItems.find(
              (item) => Number(item.id) === Number(persistedItem.id),
            ),
            ...persistedItem,
          })),
        );
      }
    } catch (error: any) {
      setItems(previousItems);
      addNotification({
        message:
          error?.response?.data?.message ||
          "No se pudo guardar el orden de los items",
        type: "error",
        duration: 4000,
      } as any);
    }
  };

  const puedeExportar = () => {
    if (!user?.role) return false;
    if (isModificationMode) return false;

    return [4, 6].includes(currentEstadoCotizacionId);
  };

  const handleAddCosto = async () => {
    if (isCotizacionReadOnly) return;

    if (!costoForm.descripcion || costoForm.monto <= 0 || !costoForm.tipo) {
      addNotification({
        message: "Ingresa un monto válido",
        type: "warning",
        duration: 4000,
      } as any);

      return;
    }

    if (costoForm.id) {
      setCostos((prev) =>
        prev.map((costo) =>
          costo.id === costoForm.id
            ? {
                ...costo,
                tipo: costoForm.tipo,
                monto: Number(costoForm.monto),
                descripcion: costoForm.descripcion || "",
                destino_entrega: entregaMultidestino
                  ? costoForm.destino_entrega || ""
                  : "",
                imagen_evidencia: costoForm.imagen_evidencia || null,
              }
            : costo,
        ),
      );

      addNotification({
        message: "Costo actualizado",
        type: "success",
        duration: 4000,
      } as any);
    } else {
      const nuevoCosto = {
        id: Date.now(),

        tipo: costoForm.tipo,

        cotizacion_id: currentCotizacionId,

        monto: Number(costoForm.monto),

        descripcion: costoForm.descripcion || "",

        destino_entrega: entregaMultidestino
          ? costoForm.destino_entrega || ""
          : "",
        imagen_evidencia: costoForm.imagen_evidencia || null,
      };

      setCostos((prev) => [...prev, nuevoCosto]);

      addNotification({
        message: "Costo agregado",
        type: "success",
        duration: 4000,
      } as any);
    }

    setCostoForm({
      id: 0,
      cotizacion_id: null,
      tipo: "viaje",
      monto: 0,
      descripcion: "",
      destino_entrega: "",
      imagen_evidencia: null,
    });
  };

  const handleDeleteCosto = async (id: number) => {
    if (isCotizacionReadOnly) return;

    setCostos((prev) => prev.filter((costo) => costo.id !== id));

    if (costoForm.id === id) {
      handleCancelEditCosto();
    }
  };

  const handleEditCosto = (costo: CotizacionCostosAdicional) => {
    if (isCotizacionReadOnly) return;

    setCostoForm({
      id: costo.id,
      cotizacion_id: costo.cotizacion_id ?? currentCotizacionId ?? null,
      tipo: costo.tipo,
      monto: Number(costo.monto || 0),
      descripcion: costo.descripcion || "",
      destino_entrega: costo.destino_entrega || "",
      imagen_evidencia: costo.imagen_evidencia || null,
    });
  };

  const handleCancelEditCosto = () => {
    setCostoForm({
      id: 0,
      cotizacion_id: currentCotizacionId || null,
      tipo: "viaje",
      monto: 0,
      descripcion: "",
      destino_entrega: "",
      imagen_evidencia: null,
    });
  };

  //PRUEBA
  const handleItemTypeSelection = (tipo: "catalogo" | "personalizado") => {
    if (isCotizacionReadOnly) return;

    setShowItemTypeModal(false);

    if (tipo === "catalogo") {
      // Abrir selector de productos
      setShowProductModal(true);
      return;
    }

    // PERSONALIZADO
    setItemForm({
      id: 1,
      descripcion: "",
      cantidad: 1,
      costo_base: 0,
      precio_venta: 0,
      costo_unitario: 0,
      costo_total: 0,
      ganancia: 0,
      subtotal: 0,
      imagen: "",
      orden: 1,
      cotizacion_id: currentCotizacionId || 0,
      producto_id: undefined,
      producto_externo_id: undefined,
      estado_cotizacion_item_id: undefined,
      aplica_costos_adicionales: true,
      destino_entrega: "",
      destinos_entrega: [],
      tipo: "externo",
      margen: 20,
      nota: "",
      marca: "",
      modelo: "",
      codigo: "",
      unidad_medida: "UND",
      garantia_meses: 12,
      disponibilidad_tipo: "stock",
      disponibilidad_dias: 3,
      proveedor: "",
      link_proveedor: "",
      proveedores: [{ nombre: "", link: "", precio: null, notas: "" }],
      importacion_calculo: null,
    });

    setShowItemFormModal(true);
  };

  const handleProductSelection = (producto: Producto) => {
    if (isCotizacionReadOnly) return;

    setShowProductModal(false);

    const precioCatalogo = calcularPrecioProductoCatalogo(
      producto,
      currentMonedaId,
      currentIncludeIgv,
      tipoCambioSolesADolar,
      tipoCambioDolarASoles,
      monedas,
    );

    setItemForm({
      id: 1,
      descripcion: producto.nombre || "",
      cantidad: 1,
      costo_base: precioCatalogo,
      precio_venta: precioCatalogo,
      costo_unitario: precioCatalogo,
      costo_total: precioCatalogo,
      ganancia: 0,
      subtotal: precioCatalogo,
      imagen: producto.imagen || producto.imagen_url || "",
      imagen_url: producto.imagen_url || producto.imagen || null,
      imagen_path: producto.imagen_path || producto.imagen || null,
      orden: 1,
      cotizacion_id: currentCotizacionId || 0,
      producto_id: producto.id,
      producto_externo_id: undefined,
      moneda_id: currentMonedaId,
      precio_incluye_igv: currentIncludeIgv,
      estado_cotizacion_item_id: undefined,
      aplica_costos_adicionales: true,
      destino_entrega: "",
      destinos_entrega: [],
      tipo: "catalogo",
      margen: 0,
      nota: "",
      marca: producto.marca || "",
      modelo: producto.modelo || "",
      codigo: producto.codigo || producto.sku || "",
      unidad_medida: producto.unidad_medida || "UND",
      garantia_meses: producto.garantia_meses || 12,
      disponibilidad_tipo: producto.disponibilidad_tipo || "stock",
      disponibilidad_dias: producto.disponibilidad_dias || 4,
      proveedor: "",
      link_proveedor: "",
      proveedores: [],
      importacion_calculo: null,
    });

    addNotification({
      message: `Producto "${producto.nombre}" seleccionado`,
      type: "success",
      duration: 3000,
    } as any);

    setShowItemFormModal(true);
  };

  const handleExternalSuggestionSelection = (suggestion: ItemForm) => {
    const sourceMonedaId = suggestion.moneda_id ?? currentMonedaId;
    const sourceIncluyeIgv = suggestion.precio_incluye_igv ?? false;
    const costoBase = convertirPrecioExternoAPlantilla(
      suggestion.costo_base ?? suggestion.costo_unitario ?? 0,
      sourceMonedaId,
      sourceIncluyeIgv,
      currentMonedaId,
      currentIncludeIgv,
      tipoCambioSolesADolar,
      tipoCambioDolarASoles,
      monedas,
    );
    const proveedores = normalizeItemProveedores(suggestion).map(
      (proveedor) => ({
        ...proveedor,
        precio:
          proveedor.precio === null || proveedor.precio === undefined
            ? null
            : convertirPrecioExternoAPlantilla(
                proveedor.precio,
                sourceMonedaId,
                sourceIncluyeIgv,
                currentMonedaId,
                currentIncludeIgv,
                tipoCambioSolesADolar,
                tipoCambioDolarASoles,
                monedas,
              ),
      }),
    );
    const primaryProveedor = getPrimaryProveedor(proveedores);
    const image =
      suggestion.imagen ||
      suggestion.imagen_url ||
      suggestion.imagen_path ||
      "";

    setItemForm((prev) => ({
      ...prev,
      descripcion: suggestion.descripcion || prev.descripcion,
      nota: suggestion.nota || "",
      marca: suggestion.marca || "",
      modelo: suggestion.modelo || "",
      codigo: suggestion.codigo || "",
      costo_base: costoBase,
      margen: 0,
      producto_id: undefined,
      producto_externo_id: suggestion.producto_externo_id,
      moneda_id: suggestion.moneda_id,
      precio_incluye_igv: suggestion.precio_incluye_igv,
      plantilla_origen_id: suggestion.plantilla_origen_id,
      plantilla_origen_nombre: suggestion.plantilla_origen_nombre,
      plantilla_ultimo_uso_nombre: suggestion.plantilla_ultimo_uso_nombre,
      proveedor: primaryProveedor.proveedor,
      link_proveedor: primaryProveedor.link_proveedor,
      proveedores,
      imagen: image,
      imagen_url: suggestion.imagen_url || image || null,
      imagen_path: suggestion.imagen_path || image || null,
      tipo: "externo",
      aplica_costos_adicionales: suggestion.aplica_costos_adicionales ?? true,
      destino_entrega: suggestion.destino_entrega || prev.destino_entrega || "",
      destinos_entrega:
        suggestion.destinos_entrega || prev.destinos_entrega || [],
      importacion_calculo: null,
    }));
  };

  const todosItemsAprobados = items.every(
    (item) => item.estado_cotizacion_item_id === 2, //  = aprobado
  );

  const handleIntercambiarMoneda = () => {
    if (isCotizacionReadOnly) return;

    if (
  !monedasReady ||
  (
    currentMonedaCodigo !== "PEN" &&
    currentMonedaCodigo !== "USD"
  )
) {
  return;
}

const esSoles = currentMonedaCodigo === "PEN";

const tipoCambioAplicable = esSoles
  ? tipoCambioSolesADolar
  : tipoCambioDolarASoles;

if (
  !Number.isFinite(tipoCambioAplicable) ||
  tipoCambioAplicable <= 0
) {
  showToast({
    title: "Tipo de cambio inválido",
    description: "Ingresa un tipo de cambio válido.",
    type: "warning",
  });

  return;
}

    const nuevoCosto = esSoles
      ? itemForm.costo_base / tipoCambioSolesADolar
      : itemForm.costo_base * tipoCambioDolarASoles;

    setItemForm((prev) => ({
      ...prev,
      costo_base: Number(nuevoCosto.toFixed(2)),
    }));
  };

  const handleExportarPdf = async () => {
    if (!puedeExportar()) return;

    if (!cotizacion?.id) return;

    setExportandoPdf(true);

    try {
      const { blob, filename } = await exportarCotizacionPdf(cotizacion.id);

      const descargado = await descargarPdfCotizacion(
        filename || "cotizacion.pdf",
        blob,
      );

      if (!descargado) {
        showToast({
          title: "Descarga cancelada",
          description:
            "No se guardó el PDF porque se canceló la selección de ubicación.",
          type: "info",
          duration: 3000,
        } as any);
        return;
      }

      showToast({
        title: "PDF exportado correctamente",
        description:
          "El documento fue generado con el nombre enviado por el backend.",
        type: "success",
        duration: 3000,
      } as any);

      setShowExportModal(false);
    } catch (error: any) {
      showToast({
        title: "Error al exportar PDF",
        description:
          error?.response?.data?.message ||
          "No se pudo generar o descargar el PDF.",
        type: "error",
        duration: 4000,
      } as any);

      console.error(error);
    } finally {
      setExportandoPdf(false);
    }
  };

  const handleExportarVersionPdf = async (version: CotizacionVersion) => {
    if (!puedeExportar() || !cotizacion?.id) return;

    setExportandoVersionId(version.id);

    try {
      const { blob, filename } = await exportarVersionCotizacionPdf(
        cotizacion.id,
        version.id,
      );

      const descargado = await descargarPdfCotizacion(
        filename ||
          `cotizacion-${cotizacion.numero}-${version.numero_version}.pdf`,
        blob,
      );

      if (descargado) {
        showToast({
          title: "Versión exportada correctamente",
          description: `Se generó el PDF de ${version.numero_version}.`,
          type: "success",
          duration: 3000,
        } as any);
      }
    } catch (error: any) {
      showToast({
        title: "Error al exportar versión",
        description:
          error?.response?.data?.message ||
          "No se pudo generar el PDF de esta versión.",
        type: "error",
        duration: 4000,
      } as any);
    } finally {
      setExportandoVersionId(null);
    }
  };

  const handleDuplicarCotizacion = async () => {
    if (!currentCotizacionId) return;

    guardedNavigate(`/cotizaciones?duplicar=${currentCotizacionId}`);
  };

  // ====== HELPERS ======

  const nombreUsuario = (() => {
    const ejecutivo = (cotizacion?.user || cotizacion?.usuario) as any;
    const nombres =
      ejecutivo?.profile?.nombres || ejecutivo?.nombres || ejecutivo?.name;
    const apellidos = ejecutivo?.profile?.apellidos || ejecutivo?.apellidos;

    if (nombres) {
      return `${nombres}${apellidos ? ` ${apellidos}` : ""}`;
    }

    return "Sin asignar";
  })();

  const ventasUsuarios = usuarios.filter((u) =>
    u.roles?.some((role) => role.name?.toUpperCase() === "VENTAS"),
  );
  const usuariosDelegacionEdicion = usuarios.filter((u) =>
    u.roles?.some((role) =>
      ["VENTAS", "SUPERADMIN"].includes(role.name?.toUpperCase()),
    ),
  );

  const nombreDelegado = (() => {
    const delegado =
      cotizacion?.delegado || usuarios.find((u) => u.id === delegadoId);
    if (!delegado) return "No delegado";
    const nombres = (delegado as any).nombres || (delegado as any).name || "";
    const apellidos = (delegado as any).apellidos || "";
    const nombreCompleto =
      `${nombres}${apellidos ? ` ${apellidos}` : ""}`.trim();
    return nombreCompleto || "Delegado desconocido";
  })();

  const nombreDelegadoCotizacion = (() => {
    const delegado =
      cotizacion?.delegado_cotizacion ||
      (cotizacion as any)?.delegadoCotizacion ||
      usuarios.find((u) => u.id === currentDelegadoCotizacionId);
    if (!delegado) return "Sin delegado de edición";
    const nombres = (delegado as any).nombres || (delegado as any).name || "";
    const apellidos = (delegado as any).apellidos || "";
    const nombreCompleto =
      `${nombres}${apellidos ? ` ${apellidos}` : ""}`.trim();
    return nombreCompleto || "Delegado desconocido";
  })();

  const resetItemForm = () => {
    setItemForm({
      id: 1,
      descripcion: "",
      cantidad: 1,
      costo_base: 0,
      margen: 20,
      nota: "",
      marca: "",
      modelo: "",
      codigo: "",
      unidad_medida: "UND",
      garantia_meses: 12,
      disponibilidad_tipo: "stock",
      disponibilidad_dias: 3,
      precio_venta: 0,
      costo_unitario: 0,
      costo_total: 0,
      ganancia: 0,
      subtotal: 0,
      imagen: "",
      orden: 1,
      cotizacion_id: currentCotizacionId || 0,
      producto_id: undefined,
      producto_externo_id: undefined,
      estado_cotizacion_item_id: undefined,
      aplica_costos_adicionales: true,
      destino_entrega: "",
      destinos_entrega: [],
      tipo: "externo" as "catalogo" | "externo",
      proveedor: "",
      link_proveedor: "",
      proveedores: [{ nombre: "", link: "", precio: null, notas: "" }],
      importacion_calculo: null,
    });
  };

  const destinosCotizacion = useMemo(() => {
    const destinos = new Set<string>();

    items.forEach((item) => {
      if (item.destino_entrega?.trim())
        destinos.add(item.destino_entrega.trim());
      item.destinos_entrega?.forEach((destino) => {
        if (destino.destino_entrega?.trim())
          destinos.add(destino.destino_entrega.trim());
      });
    });
    costos.forEach((costo) => {
      if (costo.destino_entrega?.trim())
        destinos.add(costo.destino_entrega.trim());
    });

    destinos.add("Lima Metropolitana");

    return Array.from(destinos).sort((a, b) => a.localeCompare(b));
  }, [items, costos]);

  const handleChangeItemDestino = (itemId: number, destino: string) => {
    if (isCotizacionReadOnly) return;

    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, destino_entrega: destino } : item,
      ),
    );
  };

  //RECALCULO DE ITEMS
  const { items: itemsCalculados, resumen } = useMemo(() => {
    return recalcularItems(items, costos, modoDistribucion, currentIncludeIgv, {
      tipoCalculo: isAlquilerPlantilla ? "ALQUILER" : "VENTA",
      entregaMultidestino,
    });
  }, [
    items,
    costos,
    modoDistribucion,
    currentIncludeIgv,
    isAlquilerPlantilla,
    entregaMultidestino,
  ]);

  const buildDraftSnapshot = useCallback(() => {
    if (isCotizacionReadOnly) return "";

    try {
      return JSON.stringify(buildCotizacionPayload());
    } catch (error) {
      console.warn("No se pudo construir el snapshot del borrador", error);
      return "";
    }
  }, [
    isCotizacionReadOnly,
    estadoCotizacionId,
    canChangeReviewEstado,
    cotizacion?.estado_cotizacion_id,
    itemsCalculados,
    clienteContacto,
    currentCotizacionId,
    modificacion?.cotizacion_id,
    clienteId,
    plantillaId,
    plataformaId,
    currentMonedaId,
    modoDistribucion,
    fecha,
    titulo,
    formaPago,
    entregaProvincia,
    entregaDestino,
    entregaMultidestino,
    tipoCambioSolesADolar,
    tipoCambioDolarASoles,
    validezDias,
    resumen,
    costos,
    user?.role,
    delegadoId,
  ]);

  const hasUnsavedChanges = useMemo(() => {
    const currentSnapshot = buildDraftSnapshot();

    return Boolean(
      currentSnapshot &&
      baselineDraftRef.current &&
      currentSnapshot !== baselineDraftRef.current,
    );
  }, [buildDraftSnapshot]);

  const clearLocalDraft = useCallback(() => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch (error) {
      console.warn("No se pudo limpiar el borrador local", error);
    }

    setAvailableDraft(null);
    setShowDraftModal(false);
    setConflictDraftNeedsReload(false);
    lastSavedDraftRef.current = "";
  }, [draftStorageKey]);

  const markCurrentStateAsSaved = useCallback(() => {
    const snapshot = buildDraftSnapshot();

    baselineDraftRef.current = snapshot;
    lastSavedDraftRef.current = snapshot;
  }, [buildDraftSnapshot]);

  const allowProgrammaticNavigation = useCallback(() => {
    allowNextNavigationRef.current = true;
  }, []);

  const confirmDiscardUnsavedChanges = useCallback(() => {
    if (!hasUnsavedChanges) return true;

    return window.confirm(
      `${UNSAVED_CHANGES_MESSAGE}\n\n¿Deseas salir de todos modos?`,
    );
  }, [hasUnsavedChanges]);

  const guardedNavigate = useCallback(
    (to: string | number) => {
      if (!confirmDiscardUnsavedChanges()) return;

      allowProgrammaticNavigation();
      navigate(to as any);
    },
    [allowProgrammaticNavigation, confirmDiscardUnsavedChanges, navigate],
  );

  useEffect(() => {
    if (loading || isInitialLoad || isCotizacionReadOnly) return;
    if (baselineDraftRef.current) return;

    const snapshot = buildDraftSnapshot();
    baselineDraftRef.current = snapshot;
    lastSavedDraftRef.current = snapshot;

    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (!rawDraft) return;

      const parsedDraft = JSON.parse(rawDraft) as CotizacionLocalDraft;
      if (
        parsedDraft?.version === COTIZACION_DRAFT_VERSION &&
        parsedDraft.payload &&
        JSON.stringify(parsedDraft.payload) !== snapshot
      ) {
        setAvailableDraft(parsedDraft);
        setConflictDraftNeedsReload(false);
        setShowDraftModal(true);
      }
    } catch (error) {
      console.warn("No se pudo leer el borrador local de cotizacion", error);
    }
  }, [
    buildDraftSnapshot,
    draftStorageKey,
    isCotizacionReadOnly,
    isInitialLoad,
    loading,
  ]);

  useEffect(() => {
    if (loading || isInitialLoad || isCotizacionReadOnly || showDraftModal)
      return;

    const timeout = window.setTimeout(() => {
      const snapshot = buildDraftSnapshot();
      if (
        !snapshot ||
        !baselineDraftRef.current ||
        snapshot === baselineDraftRef.current
      )
        return;
      if (snapshot === lastSavedDraftRef.current) return;

      try {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            version: COTIZACION_DRAFT_VERSION,
            savedAt: new Date().toISOString(),
            payload: JSON.parse(snapshot),
          } satisfies CotizacionLocalDraft),
        );
        lastSavedDraftRef.current = snapshot;
      } catch (error) {
        console.warn(
          "No se pudo guardar el borrador local de cotizacion",
          error,
        );
      }
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [
    buildDraftSnapshot,
    draftStorageKey,
    isCotizacionReadOnly,
    isInitialLoad,
    loading,
    showDraftModal,
  ]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = UNSAVED_CHANGES_MESSAGE;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handlePopState = () => {
      if (allowNextNavigationRef.current) {
        allowNextNavigationRef.current = false;
        return;
      }

      if (confirmDiscardUnsavedChanges()) return;

      allowNextNavigationRef.current = true;
      window.history.go(1);
    };

    window.addEventListener("popstate", handlePopState);

    return () => window.removeEventListener("popstate", handlePopState);
  }, [confirmDiscardUnsavedChanges, hasUnsavedChanges]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleDocumentClick = (event: MouseEvent) => {
      if (allowNextNavigationRef.current) {
        allowNextNavigationRef.current = false;
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (
        !anchor ||
        anchor.target ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (
        destination.pathname === location.pathname &&
        destination.search === location.search &&
        destination.hash === location.hash
      )
        return;
      if (confirmDiscardUnsavedChanges()) return;

      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("click", handleDocumentClick, true);

    return () =>
      document.removeEventListener("click", handleDocumentClick, true);
  }, [
    confirmDiscardUnsavedChanges,
    hasUnsavedChanges,
    location.hash,
    location.pathname,
    location.search,
  ]);

  const restoreLocalDraft = () => {
    if (!availableDraft?.payload) return;

    applyEditablePayload(availableDraft.payload, cotizacion);
    setEstadoCotizacionId(
      Number(availableDraft.payload.estado_cotizacion_id || estadoCotizacionId),
    );
    setShowDraftModal(false);
  };

  const discardLocalDraft = () => {
    clearLocalDraft();
    markCurrentStateAsSaved();
  };

  const reloadAfterConflictDraft = () => {
    allowProgrammaticNavigation();
    window.location.reload();
  };

  const estadoLabels: Record<number, string> = {
    1: "Borrador",
    2: "Enviada",
    3: "Parcialmente aprobada",
    4: "Aprobada",
    5: "Rechazada",
    6: "OC registrada",
  };

  const comentariosRevision = historial
    .filter((h) => h.comentario?.trim())
    .slice()
    .sort((a, b) => {
      const fechaA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const fechaB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return fechaB - fechaA;
    });

  const comentariosRevisionModificaciones = useMemo(() => {
    const byId = new Map<number, CotizacionModificacion>();

    if (
      modificacion?.comentario_revision?.trim() ||
      modificacion?.comentario_reenvio_revision?.trim()
    ) {
      byId.set(modificacion.id, modificacion);
    }

    versionesInfo?.modificaciones
      ?.filter(
        (item) =>
          item.comentario_revision?.trim() ||
          item.comentario_reenvio_revision?.trim(),
      )
      .forEach((item) => byId.set(item.id, item));

    return Array.from(byId.values()).sort((a, b) => {
      const fechaA =
        a.reviewed_at || a.submitted_at
          ? new Date(a.reviewed_at || a.submitted_at || "").getTime()
          : 0;
      const fechaB =
        b.reviewed_at || b.submitted_at
          ? new Date(b.reviewed_at || b.submitted_at || "").getTime()
          : 0;
      return fechaB - fechaA;
    });
  }, [modificacion, versionesInfo]);

  const getNombreUsuarioHistorial = (movimiento: CotizacionHistorial) => {
    const usuario = movimiento.usuario || movimiento.user;
    return usuario?.nombres || usuario?.email || "Usuario no identificado";
  };

  const cotizacionNumeroDisplay =
    cotizacion?.numero ||
    (isModificationMode && modificacion?.cotizacion_id
      ? `#${modificacion.cotizacion_id}`
      : isEditing && currentCotizacionId
        ? `#${currentCotizacionId}`
        : "Se generara al guardar");

  // ====== RENDER ======

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // const selectedCliente = clientes.find(c => c.id === clienteId);

  return (
    <div className="space-y-4 text-gray-900">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => guardedNavigate(-1)}
            className="rounded-lg p-2 hover:bg-gray-100"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              {cotizacion?.estado_cotizacion_id === 1 && (
                <CheckCircle className="h-5 w-5 text-green-500" />
              )}

              {isEditing ? "Editar Cotización" : "Nueva Cotización"}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-gray-600">
              <span>
                Numero de cotizacion:{" "}
                <span className="text-gray-900">{cotizacionNumeroDisplay}</span>
              </span>
              {cotizacion?.created_at && (
                <span className="text-xs font-medium text-gray-500">
                  · Creada:{" "}
                  {new Date(cotizacion.created_at).toLocaleString("es-PE", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "America/Lima",
                  })}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {isCotizacionAprobada && !isModificationMode && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-emerald-900">
              Cotizacion aprobada de solo lectura
            </p>
            <p className="text-sm text-emerald-700">
              Para cambiarla se debe crear una propuesta de modificacion y
              enviarla a revision.
            </p>
          </div>
          {modificacionPendiente ? (
            <button
              type="button"
              onClick={() =>
                guardedNavigate(
                  `/cotizaciones/modificaciones/${modificacionPendiente.id}/edit`,
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700"
            >
              <GitBranch className="w-4 h-4" />
              {modificacionPendiente.estado === "borrador"
                ? "Continuar modificacion"
                : "Ver modificacion pendiente"}
            </button>
          ) : canRequestModificacion ? (
            <button
              type="button"
              onClick={() => setShowSolicitudModificacionModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <GitBranch className="w-4 h-4" /> Solicitar modificacion
            </button>
          ) : null}
        </div>
      )}

      {isModificationMode && modificacion && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-blue-900">
                Propuesta V{modificacion.version_number}
                {versionesInfo?.versiones.find(
                  (version) =>
                    Number(version.id) ===
                    Number(modificacion.original_version_id),
                ) && (
                  <span className="ml-1 text-blue-700">
                    (tomada desde V
                    {
                      versionesInfo.versiones.find(
                        (version) =>
                          Number(version.id) ===
                          Number(modificacion.original_version_id),
                      )?.version_number
                    }
                    )
                  </span>
                )}{" "}
                - {modificacion.estado.replace("_", " ")}
              </p>
              <p className="text-sm text-blue-700">{modificacion.motivo}</p>
              {modificacion.comentario_revision?.trim() && (
                <p className="mt-2 text-sm text-blue-800">
                  Revision: {modificacion.comentario_revision}
                </p>
              )}
              {modificacion.comentario_reenvio_revision?.trim() && (
                <p className="mt-2 text-sm text-blue-800">
                  Reenvio: {modificacion.comentario_reenvio_revision}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                guardedNavigate(
                  `/cotizaciones/${modificacion.cotizacion_id}/view`,
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-100"
            >
              <History className="w-4 h-4" /> Ver aprobada actual
            </button>
          </div>
        </div>
      )}

      {selectedVersion && (
        <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              Viendo {selectedVersion.numero_version}
            </p>
            <p className="text-sm text-slate-200">
              Esta es una version historica guardada. Los campos estan
              bloqueados para evitar cambios accidentales.
            </p>
          </div>
          <button
            type="button"
            onClick={handleVolverVersionVigente}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100"
          >
            Ver version vigente
          </button>
        </div>
      )}

      {hasOpportunitySummary && (
        <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-slate-900 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                  <Briefcase className="h-3.5 w-3.5" />
                  Oportunidad{" "}
                  {OPORTUNIDAD_TIPO_LABELS[opportunitySummary.tipo] ||
                    opportunitySummary.tipo ||
                    ""}
                </span>
                {opportunitySummary.categoria && (
                  <span className="rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700">
                    {opportunitySummary.categoria}
                  </span>
                )}
                {linkedOpportunityLoading && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Cargando detalle
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-slate-950">
                {opportunitySummary.empresa || "Empresa no definida"}
              </h2>
              <p className="mt-1 text-sm font-semibold text-blue-900">
                {opportunitySummary.requerimiento ||
                  "Requerimiento no definido"}
              </p>
              {canOpenOportunidades && opportunitySummary.id && (
                <button
                  type="button"
                  onClick={() =>
                    guardedNavigate(
                      `/seguimiento-licitaciones?oportunidad_id=${opportunitySummary.id}`,
                    )
                  }
                  className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50"
                >
                  <ExternalLink className="h-4 w-4" />
                  Ver oportunidad
                </button>
              )}
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:w-[520px]">
              <div className="rounded-xl bg-white/80 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Vigencia
                </span>
                <p className="mt-1 font-semibold text-slate-800">
                  {opportunitySummary.vigencia
                    ? new Date(opportunitySummary.vigencia).toLocaleString(
                        "es-PE",
                        {
                          dateStyle: "short",
                          timeStyle: "short",
                          timeZone: "America/Lima",
                        },
                      )
                    : "No definida"}
                </p>
              </div>
              <div className="rounded-xl bg-white/80 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
                  <Building2 className="h-3.5 w-3.5" />
                  Forma de pago
                </span>
                <p className="mt-1 font-semibold text-slate-800">
                  {OPORTUNIDAD_FORMA_PAGO_LABELS[
                    opportunitySummary.formaPago
                  ] || "No definido"}
                </p>
              </div>
              {opportunitySummary.destinoEntrega && (
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Lugar de entrega
                  </span>
                  <p className="mt-1 font-semibold text-slate-800">
                    {opportunitySummary.destinoEntrega}
                  </p>
                </div>
              )}
              {(opportunitySummary.garantia || opportunitySummary.plazo) && (
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Garantia / plazo
                  </span>
                  <p className="mt-1 font-semibold text-slate-800">
                    {[opportunitySummary.garantia, opportunitySummary.plazo]
                      .filter(Boolean)
                      .join(" - ")}
                  </p>
                </div>
              )}
              {(opportunitySummary.carpetaServidor ||
                opportunitySummary.wherexId ||
                opportunitySummary.wherexUrl) && (
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Referencia
                  </span>
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 font-semibold text-slate-800">
                    {opportunitySummary.carpetaServidor && (
                      <span>{opportunitySummary.carpetaServidor}</span>
                    )}
                    {opportunitySummary.wherexId && (
                      <span>{opportunitySummary.wherexId}</span>
                    )}
                    {opportunitySummary.wherexUrl && (
                      <a
                        href={opportunitySummary.wherexUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                      >
                        WHEREX <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          {(opportunitySummary.observacion ||
            opportunitySummary.comentarios) && (
            <div className="mt-3 rounded-xl border border-blue-100 bg-white/80 px-3 py-2 text-sm text-slate-700">
              <span className="font-bold text-slate-900">Observaciones: </span>
              {[opportunitySummary.observacion, opportunitySummary.comentarios]
                .filter(Boolean)
                .join(" | ")}
            </div>
          )}
          {opportunityFiles.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowOpportunityFiles((current) => !current)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50"
              >
                <FileText className="h-4 w-4" />
                {showOpportunityFiles
                  ? "Ocultar archivos"
                  : `Ver archivos (${opportunityFiles.length})`}
              </button>

              {showOpportunityFiles && (
                <div className="mt-2 rounded-xl border border-blue-100 bg-white/80 p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-slate-500">
                    <FileText className="h-4 w-4" />
                    Archivos de oportunidad
                  </div>
                  <div className="flex flex-col gap-2">
                    {opportunityFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span
                          className="min-w-0 truncate text-sm font-semibold text-slate-800"
                          title={file.nombre}
                        >
                          {file.nombre}
                        </span>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handlePreviewOpportunityFile(file)
                            }
                            disabled={loadingOpportunityFileId === file.id}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"
                          >
                            {loadingOpportunityFileId === file.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                            {loadingOpportunityFileId === file.id
                              ? "Cargando"
                              : "Vista previa"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownloadOpportunityFile(file)
                            }
                            disabled={loadingOpportunityFileId === file.id}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                          >
                            {loadingOpportunityFileId === file.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                            Descargar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* FORM INFO GENERAL */}
          <CotizacionGeneralForm
            usuarioNombre={nombreUsuario}
            clienteId={clienteId}
            setClienteId={setClienteId}
            clientes={clientes}
            clientesLoading={clientesLoading}
            onClienteSearch={searchActiveClientes}
            cotizacion={cotizacion}
            plantillaId={plantillaId}
            setPlantillaId={setPlantillaId}
            monedaId={currentMonedaId}
            setMonedaId={handleSetMonedaId}
            monedas={monedas}
            monedasReady={monedasReady}
            tipoCambioSolesADolar={tipoCambioSolesADolar}
            setTipoCambioSolesADolar={setTipoCambioSolesADolar}
            tipoCambioDolarASoles={tipoCambioDolarASoles}
            setTipoCambioDolarASoles={setTipoCambioDolarASoles}
            titulo={titulo}
            setTitulo={setTitulo}
            formaPago={formaPago}
            setFormaPago={setFormaPago}
            adelanto={adelanto}
            setAdelanto={setAdelanto}
            adelantoPorcentaje={adelantoPorcentaje}
            setAdelantoPorcentaje={setAdelantoPorcentaje}
            cuotaMensual={cuotaMensual}
            setCuotaMensual={setCuotaMensual}
            cuotaMensualMeses={cuotaMensualMeses}
            setCuotaMensualMeses={setCuotaMensualMeses}
            totalCotizacion={Number(resumen.total || 0)}
            entregaProvincia={entregaProvincia}
            setEntregaProvincia={setEntregaProvincia}
            entregaDestino={entregaDestino}
            setEntregaDestino={setEntregaDestino}
            entregaMultidestino={entregaMultidestino}
            setEntregaMultidestino={setEntregaMultidestino}
            clienteContacto={clienteContacto}
            setClienteContacto={setClienteContacto}
            plataformaId={plataformaId}
            setPlataformaId={setPlataformaId}
            estado_cotizacion_id={estadoCotizacionId}
            modoDistribucion={modoDistribucion}
            setModoDistribucion={setModoDistribucion}
            fecha={fecha}
            setFecha={setFecha}
            validezDias={validezDias}
            setValidezDias={setValidezDias}
            plantillas={plantillas}
            plataformas={plataformas}
            disabled={isCotizacionReadOnly}
          />

          {/* TABLA CON DISPONIBILIDAD */}
          <CotizacionItemsTable
            items={itemsCalculados}
            modoDistribucion={modoDistribucion}
            simboloMoneda={simboloMoneda}
            monedaId={currentMonedaId}
            monedaCodigo={currentMonedaCodigo}
            tipoCambioSolesADolar={tipoCambioSolesADolar}
            estadoCotizacionId={estadoCotizacionId}
            setEstadoCotizacionId={setEstadoCotizacionId}
            onDeleteItem={handleDeleteItem}
            onDeleteItems={handleDeleteItems}
            onOpenEdit={handleOpenEditItem}
            onReorderItems={handleReorderItems}
            onToggleAplicaCostosAdicionales={
              handleToggleAplicaCostosAdicionales
            }
            entregaMultidestino={entregaMultidestino}
            destinos={destinosCotizacion}
            onDestinoChange={handleChangeItemDestino}
            todosItemsAprobados={todosItemsAprobados}
            onApproveAll={() => setEstadoCotizacionId(4)}
            onAddItem={handleOpenNewItem} // 🔥 AQUÍ
            readOnly={isCotizacionReadOnly}
            isOwnCotizacion={canViewGanancia}
            isAlquiler={isAlquilerPlantilla}
          />
        </div>

        {/* COLUMNA DERECHA */}
        <div className="space-y-6">
          {/* RESUMEN */}
          <CotizacionResumen
            resumen={resumen}
            modoDistribucion={modoDistribucion}
            simboloMoneda={simboloMoneda}
            monedaId={currentMonedaId}
            monedaCodigo={currentMonedaCodigo}
            tipoCambioSolesADolar={tipoCambioSolesADolar}
            items={itemsCalculados}
            isOwnCotizacion={canViewGanancia}
            includeIgv={currentIncludeIgv}
          />

          {!isModificationMode && (
            <div className="bg-white rounded-xl shadow-sm border p-6 text-gray-900">
              <h2 className="text-base font-semibold text-gray-800 mb-3">
                Delegado de aprobación
              </h2>
              <p className="text-sm text-gray-600 mb-3">{nombreDelegado}</p>

              {isSuperAdmin && !isViewMode && (
                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Seleccionar delegado
                  </label>
                  <select
                    value={delegadoId ?? ""}
                    onChange={(e) =>
                      setDelegadoId(
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Sin delegado</option>
                    {ventasUsuarios.map((usuario) => (
                      <option key={usuario.id} value={usuario.id}>
                        {`${usuario.nombres || (usuario as any).name || "Usuario"} ${(usuario as any).apellidos || ""}`.trim()}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-2">
                    El delegado se aplicará al guardar la cotización.
                  </p>
                </div>
              )}

              {isSuperAdmin && isViewMode && (
                <p className="text-xs text-gray-500">
                  Solo un SUPERADMIN puede cambiar el delegado desde esta vista.
                </p>
              )}
            </div>
          )}

          {(isEditing || isModificationMode) && (
            <div className="bg-white rounded-xl shadow-sm border p-6 text-gray-900">
              <h2 className="text-base font-semibold text-gray-800 mb-3">
                Delegado de edición
              </h2>
              <p className="text-sm text-gray-600 mb-3">
                {nombreDelegadoCotizacion}
              </p>

              {canDelegateCotizacionEdit && (
                <button
                  type="button"
                  onClick={() => setShowDelegacionEdicionModal(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  <UserCheck className="w-5 h-5" /> Delegar edición
                </button>
              )}

              {isCotizacionEditDelegate && (
                <p className="text-xs text-indigo-600 mt-3">
                  Puedes editar esta cotización porque fue delegada a tu
                  usuario.
                </p>
              )}
            </div>
          )}

          {versionesInfo && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                    <History className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Historial de versiones
                    </h2>
                    <p className="text-xs text-slate-500">
                      {versionesInfo.versiones.length} versiones registradas
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setHistorialExpandido(!historialExpandido)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  aria-label={
                    historialExpandido
                      ? "Contraer historial"
                      : "Expandir historial"
                  }
                >
                  {historialExpandido ? (
                    <ChevronUp className="h-5 w-5" />
                  ) : (
                    <ChevronDown className="h-5 w-5" />
                  )}
                </button>
              </div>

              {historialExpandido && (
                <div
                  className="
                      max-h-[560px]
                      overflow-y-auto
                      overscroll-contain
                      space-y-3
                      p-4
                      scrollbar-thin
                      scrollbar-thumb-slate-300
                      scrollbar-track-transparent
                    "
                >
                  {[...versionesInfo.versiones]
                    .sort(
                      (a, b) =>
                        Number(b.version_number) - Number(a.version_number),
                    )
                    .map((version) => {
                      const vigente =
                        Number(version.version_number) ===
                        Number(versionesInfo.version_vigente);

                      const seleccionada = selectedVersion?.id === version.id;

                      const modificacion = versionesInfo.modificaciones.find(
                        (item) =>
                          Number(item.version_number) ===
                            Number(version.version_number) &&
                          item.estado === "aprobada",
                      );

                      const autoaprobada =
                        modificacion?.comentario_revision
                          ?.toLowerCase()
                          .includes("aprobacion automatica") ?? false;

                      return (
                        <div
                          key={version.id}
                          className={`rounded-xl border p-4 transition ${
                            seleccionada
                              ? "border-blue-400 bg-blue-50/60"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {version.numero_version}
                              {modificacion && (
                                <span className="ml-1 font-medium text-slate-600">
                                  (tomada desde V
                                  {versionesInfo.versiones.find(
                                    (item) =>
                                      Number(item.id) ===
                                      Number(modificacion.original_version_id),
                                  )?.version_number || 1}
                                  )
                                </span>
                              )}
                            </h3>

                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                vigente
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {vigente ? "Vigente" : "Histórica"}
                            </span>
                          </div>

                          {modificacion && (
                            <div className="mt-3 space-y-2">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  autoaprobada
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {autoaprobada
                                  ? "Autoaprobada"
                                  : "Aprobación manual"}
                              </span>

                              <p className="text-sm text-slate-700">
                                {modificacion.motivo}
                              </p>

                              <p className="text-xs text-slate-500">
                                Solicitante:{" "}
                                {[
                                  modificacion.solicitante?.nombres,
                                  modificacion.solicitante?.apellidos,
                                ]
                                  .filter(Boolean)
                                  .join(" ") ||
                                  modificacion.solicitante?.email ||
                                  "No identificado"}
                              </p>

                              {modificacion.comentario_revision?.trim() && (
                                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                                  <span className="font-semibold">
                                    Revisión:{" "}
                                  </span>
                                  {modificacion.comentario_revision}
                                </div>
                              )}

                              {modificacion.comentario_reenvio_revision?.trim() && (
                                <p className="text-xs text-slate-500">
                                  Reenvío:{" "}
                                  {modificacion.comentario_reenvio_revision}
                                </p>
                              )}
                            </div>
                          )}

                          {version.approved_at && (
                            <p className="mt-3 text-xs text-slate-400">
                              {new Date(version.approved_at).toLocaleString(
                                "es-PE",
                              )}
                            </p>
                          )}

                          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                            <button
                              type="button"
                              onClick={() => handleSelectVersion(version)}
                              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="mr-1 inline h-4 w-4" />
                              Ver versión
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void handleExportarVersionPdf(version)
                              }
                              disabled={
                                exportandoVersionId !== null || !puedeExportar()
                              }
                              className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {exportandoVersionId === version.id ? (
                                <Loader2 className="mr-1 inline h-4 w-4 animate-spin" />
                              ) : (
                                <Download className="mr-1 inline h-4 w-4" />
                              )}
                              {exportandoVersionId === version.id
                                ? "Exportando..."
                                : "Exportar PDF"}
                            </button>

                            {Number(version.version_number) > 1 && (
                              <button
                                type="button"
                                onClick={() => handleVerCambiosVersion(version)}
                                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                              >
                                <GitCompareArrows className="mr-1 inline h-4 w-4" />
                                Ver cambios
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {versionesInfo.modificaciones
                    .filter((item) => item.estado !== "aprobada")
                    .map((item) => (
                      <div
                        key={`mod-${item.id}`}
                        className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-amber-900">
                            Propuesta V{item.version_number}
                            {versionesInfo.versiones.find(
                              (version) =>
                                Number(version.id) ===
                                Number(item.original_version_id),
                            ) && (
                              <span className="ml-1 font-medium">
                                (tomada desde V
                                {
                                  versionesInfo.versiones.find(
                                    (version) =>
                                      Number(version.id) ===
                                      Number(item.original_version_id),
                                  )?.version_number
                                }
                                )
                              </span>
                            )}
                          </h3>
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                            {item.estado.replace("_", " ")}
                          </span>
                        </div>

                        <p className="mt-2 text-sm text-slate-700">
                          {item.motivo}
                        </p>

                        {item.comentario_revision?.trim() && (
                          <p className="mt-2 text-xs text-slate-600">
                            Revisión: {item.comentario_revision}
                          </p>
                        )}

                        {item.comentario_reenvio_revision?.trim() && (
                          <p className="mt-1 text-xs text-slate-600">
                            Reenvío: {item.comentario_reenvio_revision}
                          </p>
                        )}

                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              guardedNavigate(
                                `/cotizaciones/modificaciones/${item.id}/edit`,
                              )
                            }
                            className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            Ver propuesta
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {comentariosRevision.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {/* Encabezado */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                    <History className="h-5 w-5" />
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Historial de aprobaciones
                    </h2>
                    <p className="text-xs text-slate-500">
                      Decisiones y observaciones de la cotización
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {comentariosRevision.length}
                </span>
              </div>

              {/* Movimientos */}
              <div className="space-y-0 px-5 py-4">
                {[...comentariosRevision]
                  .sort(
                    (a, b) =>
                      new Date(b.created_at || 0).getTime() -
                      new Date(a.created_at || 0).getTime(),
                  )
                  .map((movimiento, index, lista) => {
                    const estadoAnterior =
                      estadoLabels[movimiento.estado_anterior_id || 0] ||
                      "Sin estado";

                    const estadoNuevo =
                      estadoLabels[movimiento.estado_nuevo_id] ||
                      "Estado actualizado";

                    const esUltimo = index === lista.length - 1;

                    return (
                      <div
                        key={movimiento.id}
                        className="relative flex gap-3 pb-5 last:pb-0"
                      >
                        {/* Línea vertical */}
                        {!esUltimo && (
                          <div className="absolute bottom-0 left-[15px] top-8 w-px bg-slate-200" />
                        )}

                        {/* Indicador */}
                        <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-100 bg-indigo-50 text-indigo-600">
                          <History className="h-4 w-4" />
                        </div>

                        {/* Contenido */}
                        <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800">
                              {estadoAnterior} → {estadoNuevo}
                            </p>

                            {movimiento.created_at && (
                              <span className="text-[11px] text-slate-400">
                                {new Date(movimiento.created_at).toLocaleString(
                                  "es-PE",
                                )}
                              </span>
                            )}
                          </div>

                          {movimiento.comentario?.trim() && (
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                              {movimiento.comentario}
                            </p>
                          )}

                          <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-2">
                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">
                              {getNombreUsuarioHistorial(movimiento)
                                .trim()
                                .charAt(0)
                                .toUpperCase() || "U"}
                            </div>

                            <span className="text-xs text-slate-500">
                              {getNombreUsuarioHistorial(movimiento)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
          {isModificationMode && canReviewModificacion && (
            <div className="bg-white rounded-xl shadow-sm border p-6 space-y-3 text-gray-900">
              <h2 className="text-base font-semibold text-gray-800">
                Revision de modificacion
              </h2>
              <textarea
                value={comentarioRevisionModificacion}
                onChange={(e) =>
                  setComentarioRevisionModificacion(e.target.value)
                }
                className="w-full min-h-24 p-3 border rounded-lg resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="Comentario de revision"
              />
              <button
                onClick={handleAprobarModificacion}
                disabled={isApproving || isRejecting}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isApproving ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Aprobando...
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5" /> Aprobar modificacion
                  </>
                )}
              </button>
              <button
                onClick={handleRechazarModificacion}
                disabled={isApproving || isRejecting}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isRejecting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Rechazando...
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5" /> Rechazar modificacion
                  </>
                )}
              </button>
            </div>
          )}

          {/* BOTONES */}
          {isViewMode && (
            <div className="bg-white rounded-xl shadow-sm border p-6 space-y-3 text-gray-900">
              {canSendCotizacionToReview && (
                <button
                  onClick={handleEnviarRevision}
                  disabled={isSendingReview || itemsCalculados.length === 0}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSendingReview ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Guardando y
                      enviando...
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" /> Guardar y enviar a aprobación
                    </>
                  )}
                </button>
              )}

              {canCancelCotizacionReview && (
                <button
                  onClick={handleCancelarRevision}
                  disabled={isCancelling || isApproving || isRejecting}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-amber-100 text-amber-800 rounded-lg hover:bg-amber-200 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isCancelling ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Cancelando...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-5 h-5" /> Cancelar envio a
                      revision
                    </>
                  )}
                </button>
              )}

              {/* Mostrar si es SUPERADMIN O si es VENTAS y es delegado */}
              {canReviewCotizacion && (
                <>
                  <button
                    onClick={handleAprobarCotizacion}
                    disabled={isApproving || isRejecting}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isApproving ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />{" "}
                        Aprobando...
                      </>
                    ) : (
                      <>
                        <Check className="w-5 h-5" /> Aprobar Cotizacion
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => setShowRechazoModal(true)}
                    disabled={isApproving || isRejecting}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isRejecting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />{" "}
                        Rechazando...
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5" /> Rechazar Cotizacion
                      </>
                    )}
                  </button>
                </>
              )}

              {/* Botón para asignar delegado - solo SUPERADMIN */}
              {isSuperAdmin && currentEstadoCotizacionId === 2 && (
                <button
                  onClick={() => setShowDelegacionModal(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  <UserCheck className="w-5 h-5" /> Delegar Aprobación
                </button>
              )}

              <button
                onClick={() => setShowCostosModal(true)}
                className="w-full flex items-center gap-2 px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
              >
                <DollarSign className="w-5 h-5" /> Costos Adicionales
              </button>

              {canCreateCotizacion && currentCotizacionId && (
                <button
                  onClick={handleDuplicarCotizacion}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-slate-700 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed"
                  title="Crear una nueva cotizacion independiente a partir de esta"
                >
                  <Copy className="w-5 h-5" />
                  Duplicar cotizacion
                </button>
              )}

              {puedeExportar() && (
                <button
                  onClick={() => setShowExportModal(true)}
                  disabled={itemsCalculados.length === 0}
                  className={`w-full flex items-center gap-2 px-4 py-3 rounded-lg text-sm ${
                    itemsCalculados.length > 0
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "bg-gray-300 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  <FileSpreadsheet className="w-5 h-5" /> Exportar Documento
                </button>
              )}
            </div>
          )}
          {!isCotizacionReadOnly && (
            <div className="bg-white rounded-xl shadow-sm border p-6 space-y-3 text-gray-900">
              {((!isModificationMode &&
                currentEstadoCotizacionId === 5 &&
                canEditCotizacion) ||
                isModificacionRechazadaEditable) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Comentario para reenviar a revision
                  </label>
                  <textarea
                    value={comentarioReenvioRevision}
                    onChange={(event) =>
                      setComentarioReenvioRevision(event.target.value)
                    }
                    className="w-full min-h-24 p-3 border rounded-lg resize-y focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="Describe que se corrigio antes de enviar nuevamente"
                    maxLength={1000}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Si lo dejas vacio, se usara el comentario automatico del
                    sistema.
                  </p>
                </div>
              )}
              <button
                onClick={handleSaveCotizacion}
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Guardando...
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />{" "}
                    {isModificationMode
                      ? modificacion?.estado === "en_revision"
                        ? "Guardar cambios"
                        : "Guardar borrador"
                      : "Guardar"}
                  </>
                )}
              </button>

              {isModificationMode &&
                canEditModificacion &&
                modificacion?.estado !== "en_revision" && (
                  <button
                    onClick={handleEnviarModificacionRevision}
                    disabled={isSendingReview || saving}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isSendingReview ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" /> Guardando y
                        enviando...
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" /> Guardar y enviar a revision
                      </>
                    )}
                  </button>
                )}

              {canCancelModificacion && (
                <button
                  onClick={handleCancelarModificacion}
                  disabled={isCancelling || saving || isSendingReview}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-amber-100 text-amber-800 rounded-lg hover:bg-amber-200 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isCancelling ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Cancelando...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-5 h-5" /> Cancelar modificacion
                    </>
                  )}
                </button>
              )}

              {!isModificationMode && canSendCotizacionToReview && (
                <button
                  onClick={handleEnviarRevision}
                  disabled={
                    isSendingReview || saving || itemsCalculados.length === 0
                  }
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSendingReview ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Guardando y
                      enviando...
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" /> Guardar y enviar a aprobación
                    </>
                  )}
                </button>
              )}

              {!isModificationMode && canCancelCotizacionReview && (
                <button
                  onClick={handleCancelarRevision}
                  disabled={
                    isCancelling || saving || isApproving || isRejecting
                  }
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-amber-100 text-amber-800 rounded-lg hover:bg-amber-200 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isCancelling ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Cancelando...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-5 h-5" /> Cancelar envio a
                      revision
                    </>
                  )}
                </button>
              )}

              <button
                onClick={() => setShowCostosModal(true)}
                className="w-full flex items-center gap-2 px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
              >
                <DollarSign className="w-5 h-5" /> Costos Adicionales
              </button>

              <button
                onClick={() => setShowExportModal(true)}
                disabled={!puedeExportar() || itemsCalculados.length === 0}
                className={`w-full flex items-center gap-2 px-4 py-3 rounded-lg text-sm ${
                  puedeExportar()
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "bg-gray-300 text-gray-500 cursor-not-allowed"
                }`}
              >
                <FileSpreadsheet className="w-5 h-5" /> Exportar Documento
              </button>
            </div>
          )}
        </div>
      </div>

      {/* --- MODALES --- */}

      {/* 1. Modal Selección de Tipo de Item */}
      {showDraftModal && availableDraft && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-gray-100 px-6 py-4">
              <h2 className="text-lg font-bold text-gray-900">
                {conflictDraftNeedsReload
                  ? "Cotizacion actualizada por otro usuario"
                  : "Borrador encontrado"}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {conflictDraftNeedsReload
                  ? "Tus cambios se guardaron como borrador local para que no pierdas tu trabajo."
                  : "Hay cambios no guardados de esta cotizacion en este equipo."}
              </p>
            </div>
            <div className="space-y-3 px-6 py-5 text-sm text-gray-600">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
                Ultimo guardado local:{" "}
                {new Date(availableDraft.savedAt).toLocaleString("es-PE")}
              </div>
              {conflictDraftNeedsReload ? (
                <p>
                  Otra persona guardo esta cotizacion antes que tu. Recarga para
                  traer la version vigente; al abrir nuevamente podras recuperar
                  este borrador local.
                </p>
              ) : (
                <p>
                  Puedes recuperar el borrador para continuar editando, o
                  descartarlo y seguir con la version cargada del sistema.
                </p>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-gray-100 px-6 py-4 sm:flex-row sm:justify-end">
              {conflictDraftNeedsReload ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDraftModal(false)}
                    className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Seguir revisando
                  </button>
                  <button
                    type="button"
                    onClick={reloadAfterConflictDraft}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Recargar cotizacion
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={discardLocalDraft}
                    className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    onClick={restoreLocalDraft}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Recuperar borrador
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ItemTypeModal
        open={!isCotizacionReadOnly && showItemTypeModal}
        onClose={() => setShowItemTypeModal(false)}
        onSelect={handleItemTypeSelection}
      />

      {/* 2. Modal Catálogo de Productos */}
      <ProductModal
        open={!isCotizacionReadOnly && showProductModal}
        onClose={() => setShowProductModal(false)}
        productos={productos}
        monedas={monedas}
        searchTerm={productosSearchTerm}
        loading={productosLoading}
        total={productosTotal}
        onSearchChange={setProductosSearchTerm}
        onSelect={handleProductSelection}
      />

      {/* 3. Modal Formulario de Item */}
      <ItemFormModal
        open={showItemFormModal}
        onClose={() => setShowItemFormModal(false)}
        itemForm={itemForm}
        setItemForm={setItemForm}
        monedaId={currentMonedaId}
        monedaCodigo={currentMonedaCodigo}
        simboloMoneda={simboloMoneda}
        tipoCambioSolesADolar={tipoCambioSolesADolar}
        tipoCambioDolarASoles={tipoCambioDolarASoles}
        canViewGanancia={canViewGanancia}
        onSave={handleAddItem}
        onUpdate={() => editingItem && handleUpdateItem()} // 🔥 AQUÍ
        editingItem={editingItem}
        handleIntercambiarMoneda={handleIntercambiarMoneda}
        readOnly={isCotizacionReadOnly}
        externalItemSuggestions={externalItemSuggestions}
        onSelectExternalSuggestion={handleExternalSuggestionSelection}
        isAlquiler={isAlquilerPlantilla}
        costoSinIgv={!currentIncludeIgv}
        entregaMultidestino={entregaMultidestino}
        destinos={destinosCotizacion}
        onApplyDestinoMarginToAll={handleApplyDestinoMarginToAll}
      />

      {/* 4. Modal Costos Adicionales */}
      <CostosModal
        open={showCostosModal}
        onClose={() => setShowCostosModal(false)}
        costos={costos}
        costoForm={costoForm}
        setCostoForm={setCostoForm}
        onAddCosto={handleAddCosto}
        onDeleteCosto={handleDeleteCosto}
        onEditCosto={handleEditCosto}
        onCancelEditCosto={handleCancelEditCosto}
        readOnly={isCotizacionReadOnly}
        simboloMoneda={simboloMoneda}
        entregaMultidestino={entregaMultidestino}
        destinos={destinosCotizacion}
      />

      {showRechazoModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-4">Rechazar cotizacion</h3>
            <textarea
              value={comentarioRechazo}
              onChange={(e) => setComentarioRechazo(e.target.value)}
              className="w-full min-h-28 p-3 border rounded-lg resize-none focus:ring-2 focus:ring-red-500 outline-none"
              placeholder="Comentario del rechazo"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowRechazoModal(false);
                  setComentarioRechazo("");
                }}
                className="flex-1 px-4 py-2 border rounded-lg text-gray-600 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleRechazarCotizacion}
                disabled={isRejecting}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isRejecting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />{" "}
                    Rechazando...
                  </>
                ) : (
                  "Rechazar"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal Delegación */}
      {showSolicitudModificacionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">
              Solicitar modificacion
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Selecciona la version desde la que deseas iniciar los cambios y
              explica el motivo.
            </p>
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Version base
                  </p>
                  <p className="text-xs text-slate-500">
                    Se mostraran los cambios y motivos registrados.
                  </p>
                </div>
                {cargandoVersiones && (
                  <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                )}
              </div>
              {cargandoVersiones ? (
                <div className="py-6 text-center text-sm text-slate-500">
                  Cargando versiones...
                </div>
              ) : versionesInfo?.versiones?.length ? (
                <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
                  {[...versionesInfo.versiones]
                    .sort(
                      (a, b) =>
                        Number(b.version_number) - Number(a.version_number),
                    )
                    .map((version) => {
                      const versionModificacion =
                        versionesInfo.modificaciones.find(
                          (item) =>
                            Number(item.version_number) ===
                            Number(version.version_number),
                        );
                      const sourceVersion = versionModificacion
                        ? versionesInfo.versiones.find(
                            (item) =>
                              Number(item.id) ===
                              Number(versionModificacion.original_version_id),
                          )
                        : null;
                      const selected =
                        Number(versionOrigenId) === Number(version.id);

                      return (
                        <button
                          key={version.id}
                          type="button"
                          onClick={() => setVersionOrigenId(version.id)}
                          className={`w-full rounded-xl border p-3 text-left transition ${selected ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-300"}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-slate-900">
                                {version.numero_version}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {sourceVersion
                                  ? `Tomada desde ${sourceVersion.numero_version}`
                                  : version.notas || "Version inicial aprobada"}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2 py-1 text-[11px] font-semibold ${selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}
                            >
                              {selected ? "Seleccionada" : "Elegir"}
                            </span>
                          </div>
                          {versionModificacion?.motivo && (
                            <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                              Motivo: {versionModificacion.motivo}
                            </p>
                          )}
                          {version.approved_at && (
                            <p className="mt-2 text-[11px] text-slate-400">
                              Aprobada:{" "}
                              {new Date(version.approved_at).toLocaleString(
                                "es-PE",
                              )}
                            </p>
                          )}
                          {Number(version.version_number) > 1 && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleVerCambiosVersion(version);
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.key === "Enter" ||
                                  event.key === " "
                                ) {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  handleVerCambiosVersion(version);
                                }
                              }}
                              className="mt-2 inline-flex text-xs font-semibold text-blue-700 hover:text-blue-900"
                            >
                              Ver cambios de esta version
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              ) : (
                <p className="py-4 text-sm text-amber-700">
                  No hay versiones disponibles para seleccionar.
                </p>
              )}
            </div>
            <textarea
              value={motivoModificacion}
              onChange={(e) => setMotivoModificacion(e.target.value)}
              className="w-full min-h-28 p-3 border rounded-lg resize-none focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Motivo de la modificacion"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowSolicitudModificacionModal(false);
                  setMotivoModificacion("");
                }}
                className="flex-1 px-4 py-2 border rounded-lg text-gray-600 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleSolicitarModificacion}
                disabled={
                  solicitandoModificacion ||
                  cargandoVersiones ||
                  !versionOrigenId ||
                  !versionesInfo?.versiones?.length
                }
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {solicitandoModificacion
                  ? "Creando propuesta..."
                  : "Crear propuesta"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDelegacionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-4">Delegar aprobación</h3>
            <p className="text-sm text-gray-600 mb-4">
              Selecciona el usuario de ventas que será responsable de aprobar
              esta cotización.
            </p>
            <select
              value={delegadoSelectionId ?? ""}
              onChange={(e) =>
                setDelegadoSelectionId(
                  e.target.value ? Number(e.target.value) : null,
                )
              }
              className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 mb-4"
            >
              <option value="">Seleccionar delegado</option>
              {ventasUsuarios.map((usuario) => (
                <option key={usuario.id} value={usuario.id}>
                  {`${usuario.nombres || (usuario as any).name || "Usuario"} ${(usuario as any).apellidos || ""}`.trim()}
                </option>
              ))}
            </select>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDelegacionModal(false)}
                className="flex-1 px-4 py-3 border rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleAsignarDelegado}
                className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Asignar delegado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Modal Delegación de Edición */}
      {showDelegacionEdicionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-4">Delegar edición</h3>
            <p className="text-sm text-gray-600 mb-4">
              Selecciona el usuario de ventas que podrá editar y terminar esta
              cotización.
            </p>
            <select
              value={delegadoCotizacionSelectionId ?? ""}
              onChange={(e) =>
                setDelegadoCotizacionSelectionId(
                  e.target.value ? Number(e.target.value) : null,
                )
              }
              className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 mb-4"
            >
              <option value="">Seleccionar delegado de edición</option>
              {usuariosDelegacionEdicion.map((usuario) => (
                <option key={usuario.id} value={usuario.id}>
                  {`${usuario.nombres || (usuario as any).name || "Usuario"} ${(usuario as any).apellidos || ""}`.trim()}
                </option>
              ))}
            </select>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDelegacionEdicionModal(false)}
                className="flex-1 px-4 py-3 border rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelegarEdicionCotizacion}
                className="flex-1 px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Delegar edición
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal Exportación */}
      {previewOpportunityFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase text-slate-500">
                  Archivo de oportunidad
                </p>
                <h3 className="truncate text-lg font-bold text-slate-900">
                  {previewOpportunityFile.nombre}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const opened = openFileInNewTab(previewOpportunityFile);
                    if (!opened) {
                      showToast({
                        title: "No se pudo abrir la pestaña",
                        description:
                          "El navegador bloqueó la apertura. Usa Descargar para revisar el archivo.",
                        type: "warning",
                        duration: 4000,
                      } as any);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <ExternalLink className="h-4 w-4" />
                  Abrir en pestaña
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile(previewOpportunityFile)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpportunityFile(null)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                  aria-label="Cerrar vista previa"
                >
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-4">
              <OpportunityFilePreview file={previewOpportunityFile} />
            </div>
          </div>
        </div>
      )}

      <ExportModal
        open={puedeExportar() && showExportModal}
        onClose={() => setShowExportModal(false)}
        onExportPdf={handleExportarPdf}
        exportandoPdf={exportandoPdf}
      />

      <CotizacionCambiosModal
        abierto={comparacionVersion !== null}
        cerrar={() => setComparacionVersion(null)}
        anterior={comparacionVersion?.anterior ?? null}
        nueva={comparacionVersion?.nueva ?? null}
        verFinanzas={canViewGanancia}
      />
    </div>
  );
}

function OpportunityFilePreview({ file }: { file: OportunidadArchivo }) {
  if (!file.dataUrl) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        Este archivo no tiene una vista previa disponible. Puedes descargarlo
        para revisarlo.
      </div>
    );
  }

  if (!canPreviewFile(file)) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        El navegador no puede previsualizar este tipo de archivo. Usa Descargar
        para abrirlo.
      </div>
    );
  }

  if ((file.tipo || "").includes("image")) {
    return (
      <img
        src={file.dataUrl}
        alt={file.nombre}
        className="mx-auto h-full max-h-[82vh] w-full rounded-xl object-contain"
      />
    );
  }

  if ((file.tipo || "").includes("pdf")) {
    return (
      <iframe
        title={file.nombre}
        src={file.dataUrl}
        className="h-[82vh] w-full rounded-xl border border-slate-200 bg-white"
      />
    );
  }

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
      Vista previa solicitada para {file.nombre}. Si no se muestra
      correctamente, usa Descargar.
    </div>
  );
}
