import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Eye,
  FileSpreadsheet,
  LayoutGrid,
  List,
  LockOpen,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
// import jsPDF from "jspdf";
import "jspdf-autotable";
import { useNavigate, useSearchParams } from "react-router-dom";

import { useAuth } from "../AuthContext";
import { useNotifications } from "../NotificationContext";
import { OportunidadDetailDrawer } from "../components/licitaciones/OportunidadDetailDrawer";
import { OportunidadFormModal } from "../components/licitaciones/OportunidadFormModal";
import { EstadoBadge, getOportunidadEstadoLabel, TipoBadge, VigenciaBadge } from "../components/licitaciones/OportunidadBadges";
import PageSizeSelect from "../components/ui/PageSizeSelect";
import {
  ESTADOS_CIERRE,
  MOTIVOS_NO_CONTINUAR,
  MOTIVOS_PERDIDA,
  MOTIVOS_VENCIMIENTO,
  OPORTUNIDAD_ESTADOS,
  MOTIVOS_CIERRE_ENCARGADO,
  OPORTUNIDAD_TIPOS,
} from "../constants/licitaciones";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import {
  addComentarioOportunidad,
  addArchivoOportunidad,
  addCotizacionRelacionada,
  deleteArchivoOportunidad,
  deleteCotizacionRelacionada,
  deleteOportunidad,
  getOportunidadArchivo,
  getOportunidad,
  getOportunidades,
  getLicitacionEjecutivos,
  procesarAlertasVencimientoOportunidades,
  registrarVistaOportunidad,
  saveOportunidad,
} from "../services/licitaciones.service";
import { NOTIFICATIONS_UPDATED_EVENT } from "../services/notification.service";
import {
  descargarPdfCotizacion,
  exportarCotizacionPdf,
  getCotizacionesPaginated,
  type Cotizacion,
} from "../services/cotizacion.service";
import type {
  EjecutivoAsignado,
  Oportunidad,
  OportunidadArchivo,
  OportunidadEstado,
  OportunidadFilters,
  OportunidadFormData,
  OportunidadFiltroEstado,
  OportunidadTipo,
  OportunidadSortKey,
  SortDirection,
} from "../types/licitaciones";
import { exportExcelFile } from "../utils/exportExcel";
import { getPaginationItems } from "../utils/pagination";
import { normalizeRole } from "../utils/permissions";
import {
  createId,
  fileToOpportunityFile,
  formatDateTime,
  formatRemainingTime,
  getVigenciaAlert,
  isClosedOpportunity,
  normalizeText,
} from "../utils/licitaciones";

const DEFAULT_FILTERS: OportunidadFilters = {
  tipo: "todos",
  empresa: "",
  ejecutivo: "todos",
  estado: "todos",
  categoria: "todos",
  vigenciaDesde: "",
  vigenciaHasta: "",
  requerimiento: "",
  search: "",
};

const MIS_OPORTUNIDADES_ACTIVE_RANK: Record<OportunidadEstado, number> = {
  en_atencion: 0,
  cotizacion_generada: 1,
  sin_atender: 2,
  atendido: 3,
  ganada: 4,
  perdida: 4,
  no_se_realizara: 4,
  vencida: 4,
  cerrada: 4,
};

const LICITACIONES_STATE_PRIORITY: Record<OportunidadEstado, number> = {
  sin_atender: 0,
  en_atencion: 0,
  cotizacion_generada: 0,
  atendido: 1,
  ganada: 1,
  perdida: 1,
  no_se_realizara: 1,
  vencida: 1,
  cerrada: 1,
};

const SUPERADMIN_ACTIVE_STATE_PRIORITY: Record<string, number> = {
  en_atencion: 0,
  cotizacion_pendiente: 1,
  modificacion_cotizacion: 2,
  por_subir: 3,
};

const SORT_LABELS: Record<OportunidadSortKey, string> = {
  empresa: "Empresa",
  vigencia: "Vigencia",
  estado: "Estado",
  ejecutivo: "Ejecutivo",
  creadoEn: "Fecha de creacion",
};

const SUMMARY_ITEMS: Array<{ key: string; label: string; className: string }> = [
  { key: "total", label: "Total de oportunidades", className: "border-slate-200" },
  { key: "sin_atender", label: "Sin atender", className: "border-slate-200" },
  { key: "en_atencion", label: "En atencion", className: "border-sky-200" },
  { key: "atendido", label: "Atendidas", className: "border-teal-200" },
  { key: "cotizacion_pendiente", label: "Cotizacion pendiente", className: "border-indigo-200" },
  { key: "modificacion_cotizacion", label: "Modificacion de cotizacion", className: "border-violet-200" },
  { key: "por_subir", label: "Por subir", className: "border-blue-200" },
  { key: "ganada", label: "Ganadas", className: "border-emerald-200" },
  { key: "perdida", label: "Perdidas", className: "border-rose-200" },
  { key: "no_se_realizara", label: "No se realizara", className: "border-amber-200" },
  { key: "vencida", label: "Vencidas", className: "border-red-200" },
  { key: "proximas", label: "Proximas a vencer", className: "border-orange-200" },
];

const OPPORTUNITY_FILTER_STATES: Record<OportunidadFiltroEstado, string> = {
  ...OPORTUNIDAD_ESTADOS,
  cotizacion_pendiente: "Cotizacion pendiente",
  modificacion_cotizacion: "Modificacion de cotizacion",
  por_subir: "Por subir",
};

const getOpportunityFilterStatus = (opportunity: Oportunidad): OportunidadFiltroEstado => {
  if (opportunity.estado !== "cotizacion_generada") return opportunity.estado;

  if (opportunity.cotizaciones.some((quote) => quote.tieneModificacionPendiente)) {
    return "modificacion_cotizacion";
  }

  const hasQuotes = opportunity.cotizaciones.length > 0;
  const allQuotesApproved = hasQuotes && opportunity.cotizaciones.every((quote) =>
    String(quote.estado || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes("aprob"),
  );

  if (allQuotesApproved) {
    return "por_subir";
  }

  return "cotizacion_pendiente";
};

const getOpportunityStateSurfaceClass = (opportunity: Oportunidad): string => {
  const state = getOpportunityFilterStatus(opportunity);

  const surfaces: Record<OportunidadFiltroEstado, string> = {
    sin_atender: "bg-slate-100/90 dark:bg-slate-900/55",
    en_atencion: "bg-sky-100/80 dark:bg-sky-950/45",
    atendido: "bg-teal-100/80 dark:bg-teal-950/45",
    cotizacion_generada: "bg-indigo-100/70 dark:bg-indigo-950/40",
    cotizacion_pendiente: "bg-indigo-100/80 dark:bg-indigo-950/45",
    modificacion_cotizacion: "bg-violet-100/80 dark:bg-violet-950/45",
    por_subir: "bg-blue-100/80 dark:bg-blue-950/45",
    ganada: "bg-emerald-100/80 dark:bg-emerald-950/45",
    perdida: "bg-rose-100/80 dark:bg-rose-950/45",
    no_se_realizara: "bg-amber-100/80 dark:bg-amber-950/45",
    vencida: "bg-red-100/75 dark:bg-red-950/45",
    cerrada: "bg-slate-200/80 dark:bg-slate-800/60",
  };

  return surfaces[state] || "bg-white dark:bg-slate-950";
};

const TYPE_TABS = [
  { key: "todos", label: "Todos", description: "Todo el portafolio" },
  { key: "licitacion", label: "Licitaciones", description: "Concursos públicos" },
  { key: "privado", label: "Privados", description: "Oportunidades cerradas" },
  { key: "wherex", label: "WHEREX", description: "Canal digital" },
] as const;

const SALES_BANDEJAS = [
  { key: "disponibles", label: "Oportunidades Disponibles" },
  { key: "mis", label: "Mis Oportunidades" },
  { key: "creadas", label: "En atencion por ventas" },
] as const;

const OPPORTUNITY_EXECUTIVE_ROLES = new Set(["VENTAS", "SUPERADMIN"]);

const SUPERADMIN_BANDEJAS = [
  { key: "disponibles", label: "Oportunidades Disponibles" },
  { key: "mis", label: "Asignadas a mí" },
  { key: "en_atencion", label: "Oportunidades en Atencion" },
  { key: "atendidas", label: "Oportunidades Atendidas" },
  { key: "finalizadas", label: "Oportunidades Finalizadas" },
] as const;

const findSimilarOpportunity = (
  data: OportunidadFormData,
  opportunities: Oportunidad[],
  currentId?: string
) => {
  const empresa = normalizeText(data.empresa);
  const requerimiento = normalizeText(data.requerimiento);
  const wherexId = normalizeText(data.wherexId || "");
  const wherexUrl = normalizeText(data.wherexUrl || "");

  return opportunities.find((item) => {
    if (currentId && item.id === currentId) return false;
    if (item.tipo !== data.tipo) return false;

    const sameCompanyAndRequirement =
      empresa &&
      requerimiento &&
      normalizeText(item.empresa) === empresa &&
      normalizeText(item.requerimiento) === requerimiento;

    const sameWherexId =
      data.tipo === "wherex" &&
      wherexId &&
      normalizeText(item.wherexId || "") === wherexId;

    const sameWherexUrl =
      data.tipo === "wherex" &&
      wherexUrl &&
      normalizeText(item.wherexUrl || "") === wherexUrl;

    return sameCompanyAndRequirement || sameWherexId || sameWherexUrl;
  });
};

export default function SeguimientoLicitaciones() {
  const { user, hasPermission } = useAuth();
  const { addNotification, showToast } = useNotifications();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [opportunities, setOpportunities] = useState<Oportunidad[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<OportunidadFilters>(DEFAULT_FILTERS);
  const debouncedSearch = useDebouncedValue(filters.search, 250);
  const [sortKey, setSortKey] = useState<OportunidadSortKey>("vigencia");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [soloUrgentes, setSoloUrgentes] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [modalOpen, setModalOpen] = useState(false);
  const [newOpportunityType, setNewOpportunityType] = useState<OportunidadTipo>("privado");
  const [editing, setEditing] = useState<Oportunidad | null>(null);
  const [editingLoadingId, setEditingLoadingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<Oportunidad | null>(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [ejecutivos, setEjecutivos] = useState<EjecutivoAsignado[]>([]);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<Oportunidad | null>(null);
  const [releaseReason, setReleaseReason] = useState("");
  const [releaseError, setReleaseError] = useState("");
  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [lossTarget, setLossTarget] = useState<Oportunidad | null>(null);
  const [lossReason, setLossReason] = useState("");
  const [lossObservations, setLossObservations] = useState("");
  const [lossFile, setLossFile] = useState<File | null>(null);
  const [lossError, setLossError] = useState("");
  const [quoteLinkModalOpen, setQuoteLinkModalOpen] = useState(false);
  const [quoteLinkSearch, setQuoteLinkSearch] = useState("");
  const [quoteLinkLoading, setQuoteLinkLoading] = useState(false);
  const [quoteLinkOptions, setQuoteLinkOptions] = useState<Cotizacion[]>([]);
  const [quoteLinkSelectedId, setQuoteLinkSelectedId] = useState<number | null>(null);
  const [downloadingQuoteId, setDownloadingQuoteId] = useState<string | number | null>(null);
  const [presentingProposalId, setPresentingProposalId] = useState<string | null>(null);
  const [uploadingOpportunityFile, setUploadingOpportunityFile] = useState(false);
  const [deletingOpportunityFileId, setDeletingOpportunityFileId] = useState<string | null>(null);
  const [unlinkingQuoteId, setUnlinkingQuoteId] = useState<string | null>(null);
  const [assigningOpportunityId, setAssigningOpportunityId] = useState<string | null>(null);
  const [changingEstadoId, setChangingEstadoId] = useState<string | null>(null);
  const [deletingOpportunityId, setDeletingOpportunityId] = useState<string | null>(null);
  const [submittingLoss, setSubmittingLoss] = useState(false);
  const [commentingOpportunity, setCommentingOpportunity] = useState(false);
  const [linkingQuote, setLinkingQuote] = useState(false);
  const [releasingQuote, setReleasingQuote] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const loadRequestRef = useRef(0);
  const visibleLoadRequestRef = useRef<number | null>(null);
  const dataRequestInFlightRef = useRef(false);
  const pendingSilentRefreshRef = useRef(false);
  const lastExpirationAlertsRunRef = useRef(0);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const userName = user?.name || "Usuario";
  const currentRole = normalizeRole(user?.role);
  const isLicitacionesRole = currentRole === "LICITACIONES";
  const isManager = currentRole === "SUPERADMIN" || currentRole === "ADMIN" || currentRole === "LICITACIONES";
  const isSalesRole = currentRole === "VENTAS";
  const canCreateOpportunity = hasPermission("licitaciones.crear");
  const canOpenCotizaciones = hasPermission("cotizaciones");
  const [activeBandeja, setActiveBandeja] = useState<string>(
    currentRole === "VENTAS" ? "disponibles" : currentRole === "SUPERADMIN" ? "mis" : "todas"
  );

  const loadData = useCallback(async (options?: { silent?: boolean }) => {
    if (options?.silent && dataRequestInFlightRef.current) {
      // No descartes una actualización disparada por una acción del usuario.
      // Se ejecutará inmediatamente después de la consulta actual.
      pendingSilentRefreshRef.current = true;
      return;
    }

    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    const isVisibleLoad = !options?.silent;
    dataRequestInFlightRef.current = true;

    // Una recarga silenciosa no debe tomar el control del indicador de carga
    // inicial ni impedir que este se cierre cuando su respuesta ya llego.
    if (isVisibleLoad) {
      visibleLoadRequestRef.current = requestId;
      setLoading(true);
    }

    // Mantiene el flujo de alertas sin ejecutarlo en cada refresco del listado.
    // Las recargas silenciosas pueden ocurrir varias veces por foco o intervalo.
    const now = Date.now();
    if (now - lastExpirationAlertsRunRef.current >= 60_000) {
      lastExpirationAlertsRunRef.current = now;
      void procesarAlertasVencimientoOportunidades().then(() => {
        window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
      }).catch((error) => {
        console.warn("No se pudieron procesar alertas de vencimiento de oportunidades:", error);
      });
    }

    try {
      const items = await getOportunidades();

      if (requestId !== loadRequestRef.current) {
        // Si una recarga silenciosa se adelanto, no descartes la respuesta
        // inicial cuando la vista aun no tiene datos para mostrar.
        setOpportunities((current) => (current.length === 0 ? items : current));
        return;
      }
      setOpportunities(items);
      setEjecutivos((current) => {
        const merged = new Map<number, EjecutivoAsignado>();
        [...current, ...items.map((item) => item.ejecutivo)]
          .filter((item) => item?.id && item.nombre !== "Sin ejecutivo")
          .forEach((item) => merged.set(Number(item.id), { ...item, id: Number(item.id) }));

        if (user?.id && OPPORTUNITY_EXECUTIVE_ROLES.has(currentRole)) {
          merged.set(user.id, { id: user.id, nombre: userName, email: user.email });
        }

        return merged.size > 0 ? Array.from(merged.values()) : current;
      });
    } catch (error) {
      console.error("No se pudieron cargar oportunidades", error);
      showToastRef.current({
        title: "No se pudieron cargar oportunidades",
        description: "Se mantendran los datos visibles y puedes intentar refrescar nuevamente.",
        type: "warning",
      });
    } finally {
      dataRequestInFlightRef.current = false;
      if (isVisibleLoad && visibleLoadRequestRef.current === requestId) {
        setLoading(false);
        visibleLoadRequestRef.current = null;
      }

      if (pendingSilentRefreshRef.current) {
        pendingSilentRefreshRef.current = false;
        void loadData({ silent: true });
      }
    }
  }, [user?.email, user?.id, userName]);

  const loadExecutives = useCallback(async () => {
    const users = await getLicitacionEjecutivos().catch(() => []);
    const fromUsers = users
      .filter((item) => item.activo !== false)
      .filter((item) => item.roles?.some((role) =>
        OPPORTUNITY_EXECUTIVE_ROLES.has(normalizeRole(role.name)),
      ))
      .map((item) => ({
        id: item.id,
        nombre: `${item.nombres || ""} ${item.apellidos || ""}`.trim() || item.email,
        email: item.email,
      }));

    setEjecutivos((current) => {
      const merged = new Map<number, EjecutivoAsignado>();
      [...fromUsers]
        .filter((item) => item?.id && item.nombre !== "Sin ejecutivo")
        .forEach((item) => merged.set(Number(item.id), { ...item, id: Number(item.id) }));

      if (user?.id && OPPORTUNITY_EXECUTIVE_ROLES.has(currentRole)) {
        merged.set(user.id, { id: user.id, nombre: userName, email: user.email });
      }

      // Conserva temporalmente el catalogo anterior si una recarga secundaria falla.
      return merged.size > 0 ? Array.from(merged.values()) : current;
    });
  }, [currentRole, user?.email, user?.id, userName]);

  useEffect(() => {
    void loadData();
    void loadExecutives();
  }, [loadData, loadExecutives]);

  useEffect(() => {
    if (isLicitacionesRole) {
      setItemsPerPage(100);
      setCurrentPage(1);
    }
  }, [isLicitacionesRole]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void loadData({ silent: true });
    }, 30000);

    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") void loadData({ silent: true });
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [loadData]);

  const isAvailableOpportunity = useCallback((item: Oportunidad) => {
    const executiveId = Number(item.asignadoA ?? item.ejecutivo?.id ?? 0);
    return item.estado === "sin_atender" && executiveId === 0;
  }, []);

  const isMyOpportunity = useCallback((item: Oportunidad) => {
    if (!user?.id) return false;
    return Number(item.asignadoA ?? item.ejecutivo?.id ?? 0) === user.id;
  }, [user?.id]);

  const isCreatedByMeOpportunity = useCallback((item: Oportunidad) => {
    if (!user?.id) return false;
    if (item.creadoPorId && Number(item.creadoPorId) === Number(user.id)) return true;

    const creator = normalizeText(item.creadoPor || "");
    return Boolean(creator) && (
      creator === normalizeText(userName) ||
      creator === normalizeText(user?.email || "")
    );
  }, [user?.email, user?.id, userName]);

  const isAttentionOpportunity = useCallback((item: Oportunidad) => (
    item.estado === "en_atencion" || item.estado === "cotizacion_generada"
  ), []);

  const isAttendedOpportunity = useCallback((item: Oportunidad) => item.estado === "atendido", []);

  const salesExecutiveIds = useMemo(
    () => new Set(ejecutivos.map((ejecutivo) => Number(ejecutivo.id)).filter(Boolean)),
    [ejecutivos],
  );

  const isAssignedToOtherSalesExecutive = useCallback((item: Oportunidad) => {
    if (!user?.id) return false;

    const executiveId = Number(item.asignadoA ?? item.ejecutivo?.id ?? 0);
    if (!executiveId || executiveId === Number(user.id)) return false;

    // Esta bandeja muestra toda la cartera de otros ejecutivos,
    // independientemente del estado actual de la oportunidad.
    // Ventas no consulta el modulo Usuarios; si el catalogo de ejecutivos
    // no esta disponible, una oportunidad asignada a otro usuario se considera
    // parte de la cartera compartida y no se oculta.
    return salesExecutiveIds.size <= 1 || salesExecutiveIds.has(executiveId);
  }, [salesExecutiveIds, user?.id]);

  const scopedOpportunities = useMemo(() => {
    if (isSalesRole) {
      if (activeBandeja === "mis") return opportunities.filter(isMyOpportunity);
      if (activeBandeja === "creadas") return opportunities.filter(isAssignedToOtherSalesExecutive);
      return opportunities.filter(isAvailableOpportunity);
    }

    if (currentRole === "SUPERADMIN") {
      if (activeBandeja === "disponibles") return opportunities.filter(isAvailableOpportunity);
      if (activeBandeja === "mis") return opportunities.filter(isMyOpportunity);
      if (activeBandeja === "en_atencion") return opportunities.filter(isAttentionOpportunity);
      if (activeBandeja === "atendidas") return opportunities.filter(isAttendedOpportunity);
      if (activeBandeja === "finalizadas") return opportunities.filter((item) => isClosedOpportunity(item.estado));
      return opportunities;
    }

    if (isLicitacionesRole) return opportunities;

    if (isManager) return opportunities;

    return opportunities.filter((item) => {
      const executiveId = Number(item.ejecutivo?.id ?? 0);
      const hasNoExecutive = !item.ejecutivo?.id || executiveId === 0 || item.ejecutivo?.nombre === "Sin ejecutivo";

      return hasNoExecutive || executiveId === user?.id;
    });
  }, [activeBandeja, currentRole, isAssignedToOtherSalesExecutive, isAttentionOpportunity, isAttendedOpportunity, isAvailableOpportunity, isLicitacionesRole, isManager, isMyOpportunity, isSalesRole, opportunities, user?.id]);

  const isUrgentOpportunity = (item: Oportunidad): boolean => {
  if (isClosedOpportunity(item.estado) || item.estado === "atendido") return false;

  const remaining = new Date(item.vigencia).getTime() - Date.now();
  const warningLimit = 72 * 60 * 60 * 1000;

  return remaining > 0 && remaining <= warningLimit;
};

  const filteredOpportunities = useMemo(() => {
    const search = normalizeText(debouncedSearch);
    const vigenciaDesdeTime = filters.vigenciaDesde ? new Date(filters.vigenciaDesde).getTime() : null;
    const vigenciaHastaTime = filters.vigenciaHasta ? new Date(filters.vigenciaHasta).getTime() : null;

    return scopedOpportunities
      .filter((item) => !soloUrgentes || isUrgentOpportunity(item))
      .filter((item) => filters.tipo === "todos" || item.tipo === filters.tipo)
      .filter((item) => filters.estado === "todos" || getOpportunityFilterStatus(item) === filters.estado)
      .filter((item) => {
        if (filters.ejecutivo === "todos") return true;

        const executiveId = Number(item.asignadoA ?? item.ejecutivo?.id ?? 0);
        if (filters.ejecutivo === "sin_asignar") return executiveId === 0;

        return String(executiveId) === filters.ejecutivo;
      })
      .filter((item) => filters.categoria === "todos" || item.categoria === filters.categoria)
      .filter((item) => !filters.empresa || normalizeText(item.empresa).includes(normalizeText(filters.empresa)))
      .filter((item) => !filters.requerimiento || normalizeText(item.requerimiento).includes(normalizeText(filters.requerimiento)))
      .filter((item) => !vigenciaDesdeTime || new Date(item.vigencia).getTime() >= vigenciaDesdeTime)
      .filter((item) => !vigenciaHastaTime || new Date(item.vigencia).getTime() <= vigenciaHastaTime)
      .filter((item) => {
        if (!search) return true;
        return normalizeText(`${item.empresa} ${item.requerimiento}`).includes(search);
      })
      .sort((a, b) => {
        if (soloUrgentes) {
          return new Date(a.vigencia).getTime() - new Date(b.vigencia).getTime();
        }
        if (isLicitacionesRole) {
          const stateDiff = LICITACIONES_STATE_PRIORITY[a.estado] - LICITACIONES_STATE_PRIORITY[b.estado];
          if (stateDiff !== 0) return stateDiff;

          const dueDiff = new Date(a.vigencia).getTime() - new Date(b.vigencia).getTime();
          if (dueDiff !== 0) return dueDiff;

          return new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime();
        }

        if (currentRole === "SUPERADMIN" && ["mis", "en_atencion"].includes(activeBandeja)) {
          const stateA = a.estado === "cotizacion_generada" ? getOpportunityFilterStatus(a) : a.estado;
          const stateB = b.estado === "cotizacion_generada" ? getOpportunityFilterStatus(b) : b.estado;
          const stateDiff = (SUPERADMIN_ACTIVE_STATE_PRIORITY[stateA] ?? 9) - (SUPERADMIN_ACTIVE_STATE_PRIORITY[stateB] ?? 9);
          if (stateDiff !== 0) return stateDiff;

          const dueDiff = new Date(a.vigencia).getTime() - new Date(b.vigencia).getTime();
          if (dueDiff !== 0) return dueDiff;
        }

        if (isSalesRole && ["mis", "creadas"].includes(activeBandeja)) {
          const rankDiff = MIS_OPORTUNIDADES_ACTIVE_RANK[a.estado] - MIS_OPORTUNIDADES_ACTIVE_RANK[b.estado];
          if (rankDiff !== 0) return rankDiff;

          const dateA = new Date(a.modificadoEn || a.creadoEn || a.vigencia).getTime();
          const dateB = new Date(b.modificadoEn || b.creadoEn || b.vigencia).getTime();
          return dateB - dateA;
        }

        const direction = sortDirection === "asc" ? 1 : -1;
        const values: Record<OportunidadSortKey, [string | number, string | number]> = {
          empresa: [a.empresa, b.empresa],
          vigencia: [new Date(a.vigencia).getTime(), new Date(b.vigencia).getTime()],
          estado: [OPORTUNIDAD_ESTADOS[a.estado], OPORTUNIDAD_ESTADOS[b.estado]],
          ejecutivo: [a.ejecutivo.nombre, b.ejecutivo.nombre],
          creadoEn: [new Date(a.creadoEn).getTime(), new Date(b.creadoEn).getTime()],
        };
        const [first, second] = values[sortKey];
        return String(first).localeCompare(String(second), "es", { numeric: true }) * direction;
      });
  }, [activeBandeja, currentRole, debouncedSearch, filters, isLicitacionesRole, isSalesRole, scopedOpportunities, soloUrgentes, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filteredOpportunities.length / itemsPerPage));
  const paginationItems = getPaginationItems(currentPage, totalPages);
  const paginated = filteredOpportunities.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const selectedSummary = opportunities.find((item) => item.id === selectedId) || null;
  const selected = selectedDetail?.id === selectedId ? selectedDetail : selectedSummary;

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      setSelectedLoading(false);
      return;
    }

    let cancelled = false;
    setSelectedLoading(true);

    void getOportunidad(selectedId, { includeFileData: false })
      .then((detail) => {
        if (cancelled) return;
        setSelectedDetail(detail);
        setOpportunities((current) =>
          current.map((item) => (item.id === detail.id ? { ...item, ...detail } : item)),
        );

        void registrarVistaOportunidad(detail.id)
          .then((viewedDetail) => {
            if (!cancelled) syncSelectedOpportunity(viewedDetail);
          })
          .catch((error) => {
            console.warn("No se pudo registrar vista de oportunidad", error);
          });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("No se pudo cargar detalle de oportunidad", error);
        showToastRef.current({
          title: "No se pudo cargar el detalle",
          description: "Se mostrara la informacion disponible del listado.",
          type: "warning",
        });
      })
      .finally(() => {
        if (!cancelled) setSelectedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    const action = searchParams.get("accion");
    if (action !== "nueva" || !canCreateOpportunity) return;

    const tipo = searchParams.get("tipo") === "wherex" ? "wherex" : "privado";
    setNewOpportunityType(tipo);
    setEditing(null);
    setModalOpen(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("accion");
    nextParams.delete("tipo");
    setSearchParams(nextParams, { replace: true });
  }, [canCreateOpportunity, searchParams, setSearchParams]);

  useEffect(() => {
    const oportunidadId = searchParams.get("oportunidad_id");

    if (!oportunidadId || opportunities.length === 0) {
      return;
    }

    const exists = opportunities.some((item) => String(item.id) === String(oportunidadId));
    if (!exists) {
      return;
    }

    setSelectedId(String(oportunidadId));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("oportunidad_id");
    setSearchParams(nextParams, { replace: true });
  }, [opportunities, searchParams, setSearchParams]);

  const summary = useMemo(() => {
    const result: Record<string, number> = { total: scopedOpportunities.length, proximas: 0 };
    Object.keys(OPPORTUNITY_FILTER_STATES).forEach((key) => {
      result[key] = 0;
    });

    scopedOpportunities.forEach((item) => {
      result[getOpportunityFilterStatus(item)] += 1;
      const remaining = new Date(item.vigencia).getTime() - Date.now();
      if (!isClosedOpportunity(item.estado) && item.estado !== "atendido" && remaining > 0 && remaining <= 3 * 24 * 60 * 60 * 1000) {
        result.proximas += 1;
      }
    });

    return result;
  }, [scopedOpportunities]);

  const upcomingDueOpportunities = useMemo(() => {
    const now = Date.now();
    const warningLimit = 3 * 24 * 60 * 60 * 1000;

    return scopedOpportunities
      .filter((item) => {
        if (isClosedOpportunity(item.estado) || item.estado === "atendido") return false;

        const remaining = new Date(item.vigencia).getTime() - now;
        return remaining > 0 && remaining <= warningLimit;
      })
      .sort((a, b) => new Date(a.vigencia).getTime() - new Date(b.vigencia).getTime());
  }, [scopedOpportunities]);

  const typeSummary = useMemo(() => {
    const result = { todos: scopedOpportunities.length, licitacion: 0, privado: 0, wherex: 0 };
    scopedOpportunities.forEach((item) => {
      if (item.tipo in result) {
        result[item.tipo as keyof typeof result] += 1;
      }
    });
    return result;
  }, [scopedOpportunities]);

  const updateFilter = <K extends keyof OportunidadFilters>(key: K, value: OportunidadFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setCurrentPage(1);
  };

  const handleAssignToMe = async (opportunity: Oportunidad) => {
    if (!user?.id || !isAvailableOpportunity(opportunity) || assigningOpportunityId) return;

    const now = new Date().toISOString();
    const next: Oportunidad = {
      ...opportunity,
      ejecutivo: {
        id: user.id,
        nombre: userName,
        email: user.email,
      },
      asignadoA: user.id,
      asignadoEn: now,
      asignadoPor: userName,
      esNueva: false,
      estado: "en_atencion",
      modificadoEn: now,
      modificadoPor: userName,
      historial: [
        {
          id: createId("hist"),
          fecha: now,
          usuario: userName,
          tipo: "responsable",
          descripcion: `Oportunidad asignada a ${userName}.`,
        },
        ...opportunity.historial,
      ],
    };

    try {
      setAssigningOpportunityId(opportunity.id);
      const updated = await saveOportunidad(next);
      setOpportunities((current) => current.map((item) => item.id === opportunity.id ? updated : item));
      setEjecutivos((current) => current.some((item) => item.id === user.id)
        ? current
        : [...current, { id: user.id, nombre: userName, email: user.email }]);
      syncSelectedOpportunity(updated);
      void refreshSelectedOpportunity(opportunity.id, updated);
      const reminder = `Recuerda que tienes una cotización pendiente y se vence ${formatDateTime(next.vigencia)}.`;
      addNotification({
        title: "Cotización pendiente",
        description: reminder,
        type: "warning",
        icon: "UserCheck",
        route: "/seguimiento-licitaciones",
        targetUserId: next.ejecutivo.id,
      });
      addNotification({
        title: "Oportunidad asignada",
        description: `${userName} se asigno la oportunidad "${next.requerimiento} - ${next.empresa}".`,
        type: "info",
        icon: "UserCheck",
        route: "/seguimiento-licitaciones",
        targetRole: "SUPERADMIN",
      });
      showToast({ title: "Oportunidad asignada", description: reminder, type: "warning" });
    } finally {
      setAssigningOpportunityId(null);
    }
  };

  const handleSave = async (data: OportunidadFormData) => {
    const now = new Date().toISOString();
    const previous = editing;
    const continueToCotizacion = !previous && searchParams.get("continuar") === "cotizacion";
    const shouldAssignToCurrentUser = continueToCotizacion && Boolean(user?.id);
    const hasEstadoChange = previous && previous.estado !== data.estado;
    const estado = previous ? data.estado : "sin_atender";
    const clean = (value?: string | null) => (value || "").trim();
    const similar = findSimilarOpportunity(data, opportunities, previous?.id);

    if (similar) {
      const shouldContinue = window.confirm(
        `Ya existe una oportunidad similar:\n\n${OPORTUNIDAD_TIPOS[similar.tipo]} - ${similar.empresa}\n${similar.requerimiento}\n\n¿Deseas guardar esta oportunidad de todas maneras?`
      );

      if (!shouldContinue) return;
    }

    const next: Oportunidad = {
      id: previous?.id || createId("op"),
      tipo: data.tipo,
      empresa: clean(data.empresa),
      requerimiento: clean(data.requerimiento),
      vigencia: data.vigencia,
      ejecutivo: previous?.ejecutivo || (shouldAssignToCurrentUser
        ? { id: user!.id, nombre: userName, email: user!.email }
        : { id: 0, nombre: "Sin ejecutivo" }),
      asignadoA: previous?.asignadoA ?? (shouldAssignToCurrentUser ? user!.id : null),
      asignadoEn: previous?.asignadoEn ?? (shouldAssignToCurrentUser ? now : null),
      asignadoPor: previous?.asignadoPor ?? (shouldAssignToCurrentUser ? userName : null),
      esNueva: previous?.esNueva ?? true,
      categoria: data.categoria,
      estado: shouldAssignToCurrentUser ? "en_atencion" : estado,
      observacion: clean(data.observacion),
      creadoEn: previous?.creadoEn || now,
      creadoPorId: previous?.creadoPorId ?? user?.id ?? null,
      creadoPor: previous?.creadoPor || userName,
      modificadoEn: previous ? now : undefined,
      modificadoPor: previous ? userName : undefined,
      garantia: data.tipo === "licitacion" ? clean(data.garantia) : undefined,
      plazo: data.tipo === "licitacion" ? clean(data.plazo) : undefined,
      carpetaServidor: data.tipo === "licitacion" ? clean(data.carpetaServidor) : undefined,
      tdr: data.tdr,
      formaPago: data.tipo !== "licitacion" && data.formaPago ? data.formaPago : undefined,
      destinoEntrega: ["privado", "licitacion"].includes(data.tipo)
        ? clean(data.destinoEntrega)
        : undefined,
      wherexId: data.tipo === "wherex" ? clean(data.wherexId) : undefined,
      wherexUrl: data.tipo === "wherex" ? clean(data.wherexUrl) : undefined,
      comentariosGenerales: data.tipo === "wherex" ? clean(data.comentariosGenerales) : undefined,
      cotizacionId: data.cotizacionId || previous?.cotizacionId,
      cotizacionNumero: data.cotizacionNumero || previous?.cotizacionNumero,
      comentarios: previous?.comentarios || [],
      archivos: previous?.archivos || [],
      cotizaciones: previous?.cotizaciones || [],
      historial: [
        ...(hasEstadoChange
          ? [{
              id: createId("hist"),
              fecha: now,
              usuario: userName,
              tipo: "estado" as const,
              descripcion: `Estado cambiado de ${OPORTUNIDAD_ESTADOS[previous.estado]} a ${OPORTUNIDAD_ESTADOS[estado]}.`,
            }]
          : []),
        {
          id: createId("hist"),
          fecha: now,
          usuario: userName,
          tipo: previous ? "estado" : shouldAssignToCurrentUser ? "responsable" : "creacion",
          descripcion: previous
            ? "Oportunidad actualizada."
            : shouldAssignToCurrentUser
              ? `Oportunidad creada y asignada a ${userName}.`
              : "Oportunidad creada y publicada en disponibles.",
        },
        ...(previous?.historial || []),
      ],
    };

    try {
      const hydrateFile = async (file?: OportunidadArchivo) => {
        if (!file?.id || file.dataUrl) return file;
        return getOportunidadArchivo(file.id);
      };
      const hydratedTdr = await hydrateFile(next.tdr);
      const hydratedArchivos = await Promise.all(next.archivos.map((file) => hydrateFile(file)));
      const updated = await saveOportunidad({
        ...next,
        tdr: hydratedTdr,
        archivos: hydratedArchivos.filter((file): file is OportunidadArchivo => Boolean(file)),
      });
      setModalOpen(false);
      setEditing(null);
      syncSelectedOpportunity(updated);
      void refreshSelectedOpportunity(updated.id, updated);
      if (continueToCotizacion) {
        const params = new URLSearchParams({
          oportunidad_id: updated.id,
          oportunidad_tipo: updated.tipo,
          oportunidad_empresa: updated.empresa,
          oportunidad_requerimiento: updated.requerimiento,
          oportunidad_vigencia: updated.vigencia,
          oportunidad_categoria: updated.categoria || "",
          oportunidad_forma_pago: updated.formaPago || "",
          oportunidad_destino_entrega: updated.destinoEntrega || "",
          oportunidad_observacion: updated.observacion || "",
          oportunidad_comentarios: updated.comentariosGenerales || "",
          oportunidad_wherex_id: updated.wherexId || "",
          oportunidad_wherex_url: updated.wherexUrl || "",
        });
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("continuar");
        setSearchParams(nextParams, { replace: true });
        navigate(`/cotizaciones/new?${params.toString()}`);
        return;
      }
      showToast({ title: "Oportunidad guardada", description: "El seguimiento fue actualizado.", type: "success" });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo guardar oportunidad",
        description: response.response?.data?.message || response.message || "Revisa los datos e intenta nuevamente.",
        type: "error",
      });
      throw error;
    }
  };

  const requestCloseReason = (estado: OportunidadEstado) => {
    if (!ESTADOS_CIERRE.includes(estado)) return "";
    const examples = estado === "vencida" ? MOTIVOS_VENCIMIENTO : MOTIVOS_NO_CONTINUAR;
    return window.prompt(`Motivo obligatorio:\n${examples.join("\n")}`)?.trim() || "";
  };

  const changeEstado = async (item: Oportunidad, estado: OportunidadEstado) => {
    if (isClosedOpportunity(item.estado) || changingEstadoId) return;

    if (estado === "perdida") {
      setLossTarget(item);
      setLossReason("");
      setLossObservations("");
      setLossFile(null);
      setLossError("");
      setLossModalOpen(true);
      return;
    }

    const motivo = requestCloseReason(estado);
    if (ESTADOS_CIERRE.includes(estado) && !motivo) {
      showToast({ title: "Motivo requerido", description: "Debe registrar un motivo para cerrar la oportunidad.", type: "warning" });
      return;
    }

    setChangingEstadoId(item.id);
    try {
      const now = new Date().toISOString();
      const updated = await saveOportunidad({
        ...item,
        estado,
        motivoCierre: ESTADOS_CIERRE.includes(estado) ? motivo : item.motivoCierre,
        comentarioCierre: estado === "no_se_realizara" ? motivo : item.comentarioCierre,
        modificadoEn: now,
        modificadoPor: userName,
        historial: [
          {
            id: createId("hist"),
            fecha: now,
            usuario: userName,
            tipo: ESTADOS_CIERRE.includes(estado) ? "cierre" : "estado",
            descripcion: `Estado cambiado a ${OPORTUNIDAD_ESTADOS[estado]}${motivo ? `: ${motivo}` : ""}.`,
          },
          ...item.historial,
        ],
      });
      syncSelectedOpportunity(updated);
      void refreshSelectedOpportunity(item.id, updated);
      showToast({
        title: "Estado actualizado",
        description: `La oportunidad quedo como ${OPORTUNIDAD_ESTADOS[estado]}.`,
        type: "success",
      });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo actualizar el estado",
        description:
          response.response?.data?.message ||
          response.message ||
          "No se pudo guardar el cambio. Intenta nuevamente.",
        type: "error",
      });
    } finally {
      setChangingEstadoId(null);
    }
  };

  const closeOpportunityByManager = async (item: Oportunidad, reason: string) => {
    if (changingEstadoId || isClosedOpportunity(item.estado)) return;
    setChangingEstadoId(item.id);
    try {
      const now = new Date().toISOString();
      const updated = await saveOportunidad({
        ...item,
        estado: "cerrada",
        motivoCierre: reason,
        comentarioCierre: reason,
        modificadoEn: now,
        modificadoPor: userName,
        historial: [
          {
            id: createId("hist"),
            fecha: now,
            usuario: userName,
            tipo: "cierre",
            descripcion: `Oportunidad cerrada por encargado. Motivo: ${reason}.`,
          },
          ...item.historial,
        ],
      });
      syncSelectedOpportunity(updated);
      void refreshSelectedOpportunity(item.id, updated);
      showToast({ title: "Oportunidad cerrada", description: "El cierre administrativo quedó registrado.", type: "success" });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({ title: "No se pudo cerrar", description: response.response?.data?.message || response.message || "Intenta nuevamente.", type: "error" });
    } finally {
      setChangingEstadoId(null);
    }
  };

  const submitLoss = async () => {
    if (!lossTarget) return;
    const trimmedReason = lossReason.trim();
    if (!trimmedReason) {
      setLossError("El motivo de la pérdida es obligatorio.");
      return;
    }

    const now = new Date().toISOString();
    if (submittingLoss) return;
    setSubmittingLoss(true);
    try {
    const attachedDocument = lossFile ? await fileToOpportunityFile(lossFile, userName) : undefined;
    const observations = lossObservations.trim();
    const lessons = [trimmedReason, observations].filter(Boolean);

    const updated = await saveOportunidad({
      ...lossTarget,
      estado: "perdida",
      motivoCierre: trimmedReason,
      comentarioCierre: observations || trimmedReason,
      perdidaInfo: {
        motivo: trimmedReason,
        observacionesCliente: observations || undefined,
        documento: attachedDocument,
        fecha: now,
        usuario: userName,
      },
      leccionesAprendidas: lessons.length > 0 ? lessons : lossTarget.leccionesAprendidas,
      modificadoEn: now,
      modificadoPor: userName,
      historial: [
        {
          id: createId("hist"),
          fecha: now,
          usuario: userName,
          tipo: "cierre",
          descripcion: `Oportunidad marcada como perdida. Motivo: ${trimmedReason}${observations ? `. Observaciones: ${observations}` : ""}`,
        },
        ...lossTarget.historial,
      ],
    });

    setLossModalOpen(false);
    setLossTarget(null);
    setLossReason("");
    setLossObservations("");
    setLossFile(null);
    setLossError("");
    syncSelectedOpportunity(updated);
    void refreshSelectedOpportunity(lossTarget.id, updated);
    setSubmittingLoss(false);
    showToast({ title: "Oportunidad perdida", description: "Se registró el motivo y las observaciones de la pérdida.", type: "success" });
    } finally {
      setSubmittingLoss(false);
    }
  };

  const canDeleteOpportunity = (item: Oportunidad) => {
    const hasQuote = Boolean(item.cotizacionId || item.cotizacionNumero || item.cotizaciones.length > 0);

    return (
      hasPermission("licitaciones") &&
      isOpportunityCreator(item) &&
      item.estado === "sin_atender" &&
      isAvailableOpportunity(item) &&
      !hasQuote
    );
  };

  const handleDelete = async (item: Oportunidad) => {
    if (!canDeleteOpportunity(item)) {
      showToast({
        title: "No se puede eliminar",
        description: "Solo se pueden eliminar oportunidades sin atender, sin responsable y sin cotizacion vinculada o generada.",
        type: "warning",
      });
      return;
    }

    if (!window.confirm(`Eliminar la oportunidad de ${item.empresa}?`)) return;
    if (deletingOpportunityId) return;
    setDeletingOpportunityId(item.id);
    try {
      await deleteOportunidad(item.id);
      await loadData();
      showToast({ title: "Oportunidad eliminada", type: "success" });
    } catch {
      showToast({ title: "No se pudo eliminar", description: "Intenta nuevamente.", type: "error" });
    } finally {
      setDeletingOpportunityId(null);
    }
  };

  const handleEditOpportunity = async (item: Oportunidad) => {
    if (editingLoadingId) return;

    setEditingLoadingId(item.id);
    try {
      const detail = selectedDetail?.id === item.id
        ? selectedDetail
        : await getOportunidad(item.id, { includeFileData: false });
      setOpportunities((current) =>
        current.map((opportunity) => (opportunity.id === detail.id ? { ...opportunity, ...detail } : opportunity)),
      );
      setEditing(detail);
      setModalOpen(true);
    } catch (error) {
      console.error("No se pudo cargar oportunidad para editar", error);
      showToast({
        title: "No se pudo abrir la edicion",
        description: "Intenta nuevamente para cargar archivos y detalle completo.",
        type: "error",
      });
    } finally {
      setEditingLoadingId(null);
    }
  };

  function syncSelectedOpportunity(detail: Oportunidad) {
    setSelectedDetail(detail);
    setOpportunities((current) =>
      current.map((item) => (item.id === detail.id ? { ...item, ...detail } : item)),
    );
  }

  const refreshSelectedOpportunity = async (opportunityId: string, immediateDetail?: Oportunidad) => {
    if (immediateDetail) {
      syncSelectedOpportunity(immediateDetail);
    }

    try {
      const detail = await getOportunidad(opportunityId);
      syncSelectedOpportunity(detail);
    } catch (error) {
      console.warn("No se pudo refrescar el detalle de oportunidad", error);
    }

    // La actualización posterior no debe reemplazar la tabla por skeletons.
    void loadData({ silent: true }).catch((error) => {
      console.warn("No se pudo refrescar el listado de oportunidades", error);
    });
  };

  const handleAddComment = async (comment: string) => {
    if (!selected || commentingOpportunity) return;
    setCommentingOpportunity(true);
    try {
      await addComentarioOportunidad(selected.id, {
        id: createId("comment"),
        usuario: userName,
        fecha: new Date().toISOString(),
        comentario: comment,
      });
      await refreshSelectedOpportunity(selected.id);
    } finally {
      setCommentingOpportunity(false);
    }
  };

  const isCreatedByCurrentUser = (createdBy?: string | null, createdById?: string | number | null) => {
    if (!user?.id || !hasPermission("licitaciones.asignar")) return false;
    if (createdById && Number(createdById) === Number(user.id)) return true;

    const creator = normalizeText(createdBy || "");
    return Boolean(creator) && (
      creator === normalizeText(userName) ||
      creator === normalizeText(user?.email || "")
    );
  };

  const handleUploadOpportunityFile = async (file: File) => {
    if (!selected || uploadingOpportunityFile) return;

    setUploadingOpportunityFile(true);
    try {
      const parsed = await fileToOpportunityFile(file, userName);
      const detail = await addArchivoOportunidad(selected.id, parsed);
      syncSelectedOpportunity(detail);
      showToast({ title: "Archivo subido", description: "El documento quedo asociado a la oportunidad.", type: "success" });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo subir archivo",
        description: response.response?.data?.message || response.message || "Intenta nuevamente.",
        type: "error",
      });
    } finally {
      setUploadingOpportunityFile(false);
    }
  };

  const handleDeleteOpportunityFile = async (file: OportunidadArchivo) => {
    if (!selected || deletingOpportunityFileId) return;
    if (!window.confirm(`Eliminar el archivo "${file.nombre}"?`)) return;

    setDeletingOpportunityFileId(file.id);
    try {
      const detail = await deleteArchivoOportunidad(selected.id, file.id);
      syncSelectedOpportunity(detail);
      showToast({ title: "Archivo eliminado", type: "success" });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo eliminar archivo",
        description: response.response?.data?.message || response.message || "Solo puedes eliminar archivos subidos por ti.",
        type: "error",
      });
    } finally {
      setDeletingOpportunityFileId(null);
    }
  };

  const handleUnlinkQuote = async (relacionId: string) => {
    if (!selected || unlinkingQuoteId) return;
    const quote = selected.cotizaciones.find((item) => item.id === relacionId);
    if (!quote) return;
    const estadoCotizacion = normalizeText(quote.estado || "");
    const puedeLiberarBorradorVencido = selected.estado === "vencida" && estadoCotizacion.includes("borrador");
    const mensaje = puedeLiberarBorradorVencido
      ? `La cotizacion ${quote.numero} esta en borrador y la oportunidad vencio. Se liberara para reutilizarla. Continuar?`
      : `Desvincular la cotizacion ${quote.numero}?`;

    if (!window.confirm(mensaje)) return;

    setUnlinkingQuoteId(relacionId);
    try {
      const detail = await deleteCotizacionRelacionada(selected.id, relacionId);
      syncSelectedOpportunity(detail);
      showToast({
        title: "Cotizacion desvinculada",
        description: puedeLiberarBorradorVencido
          ? "La cotizacion quedo disponible para reutilizarse."
          : "La oportunidad quedo actualizada.",
        type: "success",
      });
      await loadData();
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo desvincular",
        description: response.response?.data?.message || response.message || "Solo puedes desvincular cotizaciones que vinculaste manualmente.",
        type: "error",
      });
    } finally {
      setUnlinkingQuoteId(null);
    }
  };

  const handleGenerateQuote = async () => {
    if (!selected) return;
    if (!canManageOpportunityQuote(selected)) {
      showToast({
        title: "No autorizado",
        description: "Solo el ejecutivo asignado puede generar o vincular cotizaciones para esta oportunidad.",
        type: "warning",
      });
      return;
    }

    const params = new URLSearchParams({
      oportunidad_id: selected.id,
      oportunidad_tipo: selected.tipo,
      oportunidad_empresa: selected.empresa,
      oportunidad_requerimiento: selected.requerimiento,
      oportunidad_vigencia: selected.vigencia,
      oportunidad_categoria: selected.categoria || "",
      oportunidad_garantia: selected.garantia || "",
      oportunidad_plazo: selected.plazo || "",
      oportunidad_forma_pago: selected.formaPago || "",
      oportunidad_destino_entrega: selected.destinoEntrega || "",
      oportunidad_observacion: selected.observacion || "",
      oportunidad_comentarios: selected.comentariosGenerales || "",
      oportunidad_carpeta_servidor: selected.carpetaServidor || "",
      oportunidad_wherex_id: selected.wherexId || "",
      oportunidad_wherex_url: selected.wherexUrl || "",
    });

    navigate(`/cotizaciones/new?${params.toString()}`);
  };

  const handleMarkQuoteDone = async () => {
    if (!selected || !canManageOpportunityQuote(selected) || isClosedOpportunity(selected.estado)) return;
    setQuoteLinkSearch(selected.empresa);
    setQuoteLinkSelectedId(null);
    setQuoteLinkModalOpen(true);
  };

  useEffect(() => {
    if (!quoteLinkModalOpen) return;

    let cancelled = false;
    setQuoteLinkLoading(true);

    void getCotizacionesPaginated({
      page: 1,
      perPage: 10,
      search: quoteLinkSearch,
    })
      .then((response) => {
        if (!cancelled) setQuoteLinkOptions(response.data || []);
      })
      .catch(() => {
        if (!cancelled) setQuoteLinkOptions([]);
      })
      .finally(() => {
        if (!cancelled) setQuoteLinkLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [quoteLinkModalOpen, quoteLinkSearch]);

  const handleLinkExistingQuote = async () => {
    if (!selected || !quoteLinkSelectedId || linkingQuote) return;

    const cotizacion = quoteLinkOptions.find((item) => Number(item.id) === Number(quoteLinkSelectedId));
    if (!cotizacion) {
      showToast({ title: "Selecciona una cotizacion", description: "Elige una cotizacion para vincularla.", type: "warning" });
      return;
    }

    const cotizacionData = cotizacion as any;

    setLinkingQuote(true);
    try {
      await addCotizacionRelacionada(selected.id, userName, {
        cotizacion_id: Number(cotizacion.id),
        numero: cotizacion.numero,
        estado: cotizacionData.estadoCotizacion?.nombre || cotizacionData.estado_cotizacion?.nombre || "registrada",
        monto: Number(cotizacion.total || 0),
        moneda: cotizacionData.moneda?.codigo || cotizacionData.codigo_moneda,
        origen: "vinculada",
      });

      setQuoteLinkModalOpen(false);
      setQuoteLinkSelectedId(null);
      await refreshSelectedOpportunity(selected.id);
      showToast({
        title: "Cotizacion vinculada",
        description: `${cotizacion.numero || `#${cotizacion.id}`} quedo asociada a la oportunidad.`,
        type: "success",
      });
    } catch (error) {
      const response = error as { response?: { data?: { message?: string } }; message?: string };
      showToast({
        title: "No se pudo vincular",
        description: response.response?.data?.message || response.message || "La cotizacion no pudo vincularse a esta oportunidad.",
        type: "error",
      });
    } finally {
      setLinkingQuote(false);
    }
  };

  const handleDownloadQuotePdf = async (cotizacionId: string | number) => {
    const parsedId = Number(cotizacionId);
    if (!parsedId || downloadingQuoteId) return;

    setDownloadingQuoteId(cotizacionId);
    try {
      const { blob, filename } = await exportarCotizacionPdf(parsedId, { desdeOportunidad: true });
      await descargarPdfCotizacion(filename || `cotizacion-${parsedId}.pdf`, blob);
    } catch (error) {
      console.error("Error al descargar PDF de cotizacion vinculada:", error);
      showToast({
        title: "No se pudo descargar el PDF",
        description: "Solo se puede descargar si la cotizacion esta aprobada y sin modificacion pendiente.",
        type: "error",
      });
    } finally {
      setDownloadingQuoteId(null);
    }
  };

  const handleMarkProposalPresented = async (file: File) => {
    if (!selected || !["cotizacion_generada", "vencida"].includes(selected.estado) || presentingProposalId) return;
    if (!canMarkProposalPresented(selected)) {
      showToast({
        title: "No autorizado",
        description: "No tienes permiso para marcar esta oportunidad como presentada.",
        type: "warning",
      });
      return;
    }

    const now = new Date().toISOString();
    const wasExpired = selected.estado === "vencida" || new Date(selected.vigencia).getTime() <= Date.now();
    setPresentingProposalId(selected.id);
    try {
      const evidence = await fileToOpportunityFile(file, userName);
      const updated = await saveOportunidad({
        ...selected,
        archivos: [evidence, ...selected.archivos],
        ...( { presentacionEvidencia: evidence } as { presentacionEvidencia: OportunidadArchivo }),
        estado: "atendido",
        modificadoEn: now,
        modificadoPor: userName,
        historial: [
          {
            id: createId("hist"),
            fecha: now,
            usuario: userName,
            tipo: "estado",
            descripcion: wasExpired
              ? `Propuesta presentada fuera de registro con evidencia ${evidence.nombre}, posterior al vencimiento.`
              : `Propuesta presentada/subida con evidencia ${evidence.nombre}.`,
          },
          ...selected.historial,
        ],
      });

      syncSelectedOpportunity(updated);
      void refreshSelectedOpportunity(selected.id, updated);
      showToast({
        title: "Propuesta presentada",
        description: wasExpired
          ? "La oportunidad quedo marcada como atendida con registro posterior al vencimiento."
          : "La oportunidad quedo marcada como atendida.",
        type: "success",
      });
    } finally {
      setPresentingProposalId(null);
    }
  };

  const canReleaseOpportunity = (item: Oportunidad) => {
    if (!user?.id || !hasPermission("licitaciones.editar")) return false;
    if (currentRole === "SUPERADMIN") return true;
    return Number(item.asignadoA ?? item.ejecutivo?.id ?? 0) === user.id;
  };

  const isOpportunityCreator = (item: Oportunidad) => {
    return isCreatedByMeOpportunity(item);
  };

  const canManageOpportunityQuote = (item: Oportunidad) => {
    if (!user?.id || !hasPermission("cotizaciones.crear")) return false;
    if (isClosedOpportunity(item.estado)) return false;
    if (item.tipo === "privado" && !["en_atencion", "cotizacion_generada"].includes(item.estado)) return false;
    if (item.tipo !== "privado" && item.estado !== "en_atencion") return false;
    if (item.tipo !== "privado" && (item.cotizacionId || item.cotizacionNumero || item.cotizaciones.length > 0)) return false;

    return Number(item.asignadoA ?? item.ejecutivo?.id ?? 0) === Number(user.id);
  };

  const canMarkProposalPresented = (item: Oportunidad) => {
    if (!user?.id || !hasPermission("licitaciones.editar")) return false;
    if (!["cotizacion_generada", "vencida"].includes(item.estado)) return false;

    if (item.tipo === "licitacion") {
      return hasPermission("licitaciones.marcar_atendida") || currentRole === "LICITACIONES" || isOpportunityCreator(item);
    }

    if (item.tipo === "privado") {
      const allQuotesApproved = item.cotizaciones.length > 0 && item.cotizaciones.every((quote) =>
        String(quote.estado || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes("aprob"),
      );

      if (!allQuotesApproved) return false;
    }

    if (currentRole === "VENTAS" && isOpportunityCreator(item)) return true;

    return Number(item.asignadoA ?? item.ejecutivo?.id ?? 0) === Number(user.id);
  };

  const openReleaseModal = (item: Oportunidad) => {
    if (!canReleaseOpportunity(item)) {
      showToast({ title: "No autorizado", description: "Solo el ejecutivo asignado o el superadmin puede liberar la cotización.", type: "warning" });
      return;
    }

    setReleaseTarget(item);
    setReleaseReason("");
    setReleaseError("");
    setReleaseModalOpen(true);
  };

  const handleReleaseQuote = async (item: Oportunidad, reason: string) => {
    if (releasingQuote) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setReleaseError("Escribe el motivo para liberar la oportunidad.");
      return;
    }

    setReleasingQuote(true);
    const now = new Date().toISOString();
    const updated = await saveOportunidad({
      ...item,
      ejecutivo: { id: 0, nombre: "Sin ejecutivo" },
      asignadoA: null,
      asignadoEn: null,
      asignadoPor: null,
      esNueva: false,
      estado: "sin_atender",
      motivoCierre: trimmed,
      comentarioCierre: trimmed,
      modificadoEn: now,
      modificadoPor: userName,
      historial: [
        {
          id: createId("hist"),
          fecha: now,
          usuario: userName,
          tipo: "cierre",
          descripcion: `Oportunidad liberada: ${trimmed}`,
        },
        ...item.historial,
      ],
    });
    setReleaseModalOpen(false);
    setReleaseTarget(null);
    setReleaseReason("");
    setReleaseError("");
    syncSelectedOpportunity(updated);
    void refreshSelectedOpportunity(item.id, updated);
    setReleasingQuote(false);
    showToast({ title: "Cotización liberada", description: "La oportunidad volvió a estar disponible para asignarse.", type: "success" });
  };

  const exportRows = filteredOpportunities.map((item) => ({
    tipo: OPORTUNIDAD_TIPOS[item.tipo],
    empresa: item.empresa,
    requerimiento: item.requerimiento,
    ejecutivo: item.ejecutivo.nombre,
    categoria: item.categoria,
    estado: OPORTUNIDAD_ESTADOS[item.estado],
    vigencia: formatDateTime(item.vigencia),
    tiempo_restante: formatRemainingTime(item.vigencia, item.estado),
  }));

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    await exportExcelFile({
      filename: "seguimiento-licitaciones.xlsx",
      title: "Seguimiento de Licitaciones",
      columns: [
        { header: "Tipo", key: "tipo", width: 18 },
        { header: "Empresa", key: "empresa", width: 28 },
        { header: "Requerimiento", key: "requerimiento", width: 42 },
        { header: "Ejecutivo", key: "ejecutivo", width: 24 },
        { header: "Categoria", key: "categoria", width: 20 },
        { header: "Estado", key: "estado", width: 22 },
        { header: "Vigencia", key: "vigencia", width: 22 },
        { header: "Tiempo restante", key: "tiempo_restante", width: 18 },
      ],
      rows: exportRows,
    }).finally(() => setExportingExcel(false));
  };

  // const handleExportPdf = () => {
  //   const doc = new jsPDF({ orientation: "landscape" });
  //   doc.text("Seguimiento de Licitaciones", 14, 16);
  //   (doc as unknown as { autoTable: (options: object) => void }).autoTable({
  //     startY: 22,
  //     head: [["Tipo", "Empresa", "Requerimiento", "Ejecutivo", "Categoria", "Estado", "Vigencia", "Tiempo"]],
  //     body: exportRows.map((row) => [
  //       row.tipo,
  //       row.empresa,
  //       row.requerimiento,
  //       row.ejecutivo,
  //       row.categoria,
  //       row.estado,
  //       row.vigencia,
  //       row.tiempo_restante,
  //     ]),
  //     styles: { fontSize: 8 },
  //     headStyles: { fillColor: [37, 99, 235] },
  //   });
  //   doc.save("seguimiento-licitaciones.pdf");
  // };

  // const handleImportExcel = async (file?: File) => {
  //   if (!file) return;
  //   const ExcelJS = await import("exceljs");
  //   const workbook = new ExcelJS.Workbook();
  //   const buffer = await file.arrayBuffer();
  //   await workbook.xlsx.load(buffer);
  //   const sheet = workbook.worksheets[0];
  //   const now = new Date().toISOString();
  //   const imported: Oportunidad[] = [];

  //   sheet.eachRow((row, rowNumber) => {
  //     if (rowNumber === 1) return;
  //     const empresa = String(row.getCell(1).value || "").trim();
  //     const requerimiento = String(row.getCell(2).value || "").trim();
  //     if (!empresa || !requerimiento) return;

  //     imported.push({
  //       id: createId("imp"),
  //       tipo: "privado",
  //       empresa,
  //       requerimiento,
  //       vigencia: toDatetimeLocalValue(new Date(row.getCell(3).value?.toString() || Date.now() + 2 * 24 * 60 * 60 * 1000)),
  //       ejecutivo: { id: 0, nombre: "Sin ejecutivo" },
  //       asignadoA: null,
  //       asignadoEn: null,
  //       asignadoPor: null,
  //       esNueva: true,
  //       categoria: String(row.getCell(4).value || CATEGORIAS_OPORTUNIDAD[0]),
  //       estado: "sin_atender",
  //       observacion: "Importado desde Excel.",
  //       creadoEn: now,
  //       creadoPor: userName,
  //       formaPago: "credito_30",
  //       comentarios: [],
  //       archivos: [],
  //       cotizaciones: [],
  //       historial: [{
  //         id: createId("hist"),
  //         fecha: now,
  //         usuario: userName,
  //         tipo: "creacion",
  //         descripcion: "Oportunidad importada desde Excel.",
  //       }],
  //     });
  //   });

  //   for (const item of imported) {
  //     await saveOportunidad(item);
  //   }

  //   await loadData();
  //   showToast({ title: "Importacion completada", description: `${imported.length} registros importados.`, type: "success" });
  //   if (importInputRef.current) importInputRef.current.value = "";
  // };

  const bandejas = currentRole === "VENTAS"
    ? SALES_BANDEJAS
    : currentRole === "SUPERADMIN"
      ? SUPERADMIN_BANDEJAS
      : [];

  const getBandejaCount = (key: string) => {
    if (key === "disponibles") return opportunities.filter(isAvailableOpportunity).length;
    if (key === "mis") return opportunities.filter(isMyOpportunity).length;
    if (key === "creadas") return opportunities.filter(isAssignedToOtherSalesExecutive).length;
    if (key === "en_atencion") return opportunities.filter(isAttentionOpportunity).length;
    if (key === "atendidas") return opportunities.filter(isAttendedOpportunity).length;
    if (key === "finalizadas") return opportunities.filter((item) => isClosedOpportunity(item.estado)).length;
    return opportunities.length;
  };

  const isInitialLoading = loading && opportunities.length === 0;
  const isRefreshing = loading && opportunities.length > 0;
  const showEstadoCards = !(isSalesRole && ["disponibles", "creadas"].includes(activeBandeja));
  const showEstadoSelect = !showEstadoCards;

  const sortButton = (key: OportunidadSortKey) => (
    <button
      type="button"
      onClick={() => {
        if (sortKey === key) {
          setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
        } else {
          setSortKey(key);
          setSortDirection("asc");
        }
      }}
      className="inline-flex items-center gap-1 font-semibold hover:text-blue-600"
    >
      {SORT_LABELS[key]}
      {sortKey === key && <span>{sortDirection === "asc" ? "ASC" : "DESC"}</span>}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full text-[11px] font-bold uppercase tracking-[0.2em] text-blue-700 dark:text-blue-300">Gestion comercial</p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Seguimiento de oportunidades</h1>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Centraliza licitaciones, privados y WHEREX en un solo panel comercial con seguimiento visual para cada ejecutivo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateOpportunity && (
            <button type="button" onClick={() => { setEditing(null); setModalOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-700/20 transition hover:bg-blue-800">
              <Plus size={18} />
              Nuevo
            </button>
          )}
          <button type="button" onClick={handleExportExcel} disabled={exportingExcel} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900">
            {exportingExcel ? <Loader2 size={18} className="animate-spin" /> : <FileSpreadsheet size={18} />}
            {exportingExcel ? "Exportando..." : "Excel"}
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 shadow-sm dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          <Loader2 className="h-5 w-5 animate-spin" />
          <div>
            <p>{isInitialLoading ? "Cargando oportunidades..." : "Actualizando oportunidades..."}</p>
            <p className="text-xs font-medium text-blue-600/80 dark:text-blue-200/80">
              Estamos sincronizando oportunidades, responsables, estados y vigencias.
            </p>
          </div>
        </div>
      )}

      {(upcomingDueOpportunities.length > 0 || soloUrgentes) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/60 dark:text-amber-200 dark:ring-amber-500/40">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">
                  {upcomingDueOpportunities.length === 1
                    ? "1 oportunidad proxima a vencer"
                    : `${upcomingDueOpportunities.length} oportunidades proximas a vencer`}
                </p>
                <p className="mt-1 text-xs font-medium text-amber-800/90 dark:text-amber-100/80">
                  {upcomingDueOpportunities.length > 0
                    ? `La más cercana vence ${formatDateTime(upcomingDueOpportunities[0].vigencia)}: ${upcomingDueOpportunities[0].empresa} - ${upcomingDueOpportunities[0].requerimiento}`
                    : "Ya no hay oportunidades próximas a vencer en esta bandeja."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSoloUrgentes((current) => !current);
                setCurrentPage(1);
              }}
              aria-pressed={soloUrgentes}
              className={`inline-flex h-10 items-center justify-center rounded-xl border px-4 text-sm font-semibold shadow-sm transition ${
                soloUrgentes
                  ? "border-amber-600 bg-amber-600 text-white hover:bg-amber-700"
                  : "border-amber-300 bg-white text-amber-800 hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-900/50"
              }`}
            >
              {soloUrgentes ? "Mostrar todas" : "Mostrar solo urgentes"}
            </button>
          </div>
        </div>
      )}

      {bandejas.length > 0 && (
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          {bandejas.map((bandeja) => {
            const active = activeBandeja === bandeja.key;
            return (
              <button
                key={bandeja.key}
                type="button"
                onClick={() => {
                  setActiveBandeja(bandeja.key);
                  setSoloUrgentes(false);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-blue-700 text-white shadow-sm shadow-blue-700/20"
                    : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-900"
                }`}
              >
                {bandeja.label}
                <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}>
                  {getBandejaCount(bandeja.key)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="absolute inset-y-0 left-0 flex w-4 gap-1 pl-1.5">
          <span className="my-4 w-1 rounded-full bg-[#e52f7f]" />
          <span className="my-4 w-1 rounded-full bg-[#22a7df]" />
          <span className="my-4 w-1 rounded-full bg-[#8bc53f]" />
        </div>
        <div className="absolute inset-x-0 top-0 h-1 bg-[#0f3f8f]" />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl pl-5">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#0f3f8f]">Canal comercial</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-950">Seguimiento comercial</h2>
            <p className="mt-1 text-xs text-slate-500">
              Filtra por licitaciones, privados o WHEREX y prioriza la cartera desde una vista más visual.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TYPE_TABS.map((tab) => {
              const active = filters.tipo === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => updateFilter("tipo", tab.key as OportunidadFilters["tipo"])}
                  className={`min-w-[120px] rounded-lg border px-3 py-2 text-left transition ${
                    active
                      ? "border-blue-700 bg-blue-700 text-white shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-200 hover:bg-white"
                  }`}
                >
                  <div className="text-sm font-semibold">{tab.label}</div>
                  <div className={`text-[11px] ${active ? "text-blue-100" : "text-slate-500"}`}>{tab.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {TYPE_TABS.map((tab) => (
            <div key={tab.key} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{tab.label}</p>
              <p className="mt-0.5 text-xl font-bold text-blue-800 dark:text-blue-300">{typeSummary[tab.key as keyof typeof typeSummary]}</p>
            </div>
          ))}
        </div>
      </div>

      {showEstadoCards && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-12">
          {SUMMARY_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === "total") {
                  setFilters((current) => ({
                    ...current,
                    estado: "todos",
                    ejecutivo: "todos",
                  }));
                  setCurrentPage(1);
                } else if (item.key in OPPORTUNITY_FILTER_STATES) {
                  updateFilter(
                    "estado",
                    filters.estado === item.key ? "todos" : item.key as OportunidadFiltroEstado,
                  );
                }
              }}
              className={`rounded-lg border bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md dark:bg-slate-950 ${item.className} ${
                filters.estado === item.key ? "ring-2 ring-blue-400" : ""
              }`}
            >
              <p className="min-h-8 text-[11px] font-semibold leading-4 text-slate-500">{item.label}</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white">{summary[item.key] || 0}</p>
            </button>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-4">
        <div className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${
          showEstadoSelect
            ? "xl:grid-cols-[minmax(260px,1fr)_minmax(190px,220px)_minmax(190px,220px)_auto]"
            : "xl:grid-cols-[minmax(280px,1fr)_minmax(220px,280px)_auto]"
        }`}>
          <label className="relative md:col-span-2 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              placeholder="Buscar empresa o requerimiento"
            />
          </label>
          {showEstadoSelect && (
            <select value={filters.estado} onChange={(event) => updateFilter("estado", event.target.value as OportunidadFilters["estado"])} className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white">
              <option value="todos">Todos los estados</option>
              {Object.entries(OPPORTUNITY_FILTER_STATES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
          <select value={filters.ejecutivo} onChange={(event) => updateFilter("ejecutivo", event.target.value)} className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white">
            <option value="todos">Todos los ejecutivos</option>
            <option value="sin_asignar">Sin asignar</option>
            {ejecutivos.map((ejecutivo) => <option key={ejecutivo.id} value={ejecutivo.id}>{ejecutivo.nombre}</option>)}
          </select>
          <div className="inline-flex h-10 w-full rounded-lg border border-slate-300 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-900 md:col-span-2 xl:col-span-1 xl:w-auto">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold xl:flex-none ${viewMode === "table" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
              title="Vista tabla"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold xl:flex-none ${viewMode === "cards" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
              title="Vista tarjetas"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-sm dark:border-slate-800 dark:bg-slate-900/50">
          <div className="font-semibold text-slate-700 dark:text-slate-200">
            {isInitialLoading ? "Preparando listado" : `${filteredOpportunities.length} oportunidades encontradas`}
          </div>
          {isRefreshing && (
            <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-100 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/60">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Actualizando
            </span>
          )}
        </div>
        <div className={`grid min-w-0 max-w-full gap-3 p-3 ${viewMode === "cards" ? "md:grid-cols-2 2xl:grid-cols-3" : "xl:hidden"}`}>
          {isInitialLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-44 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
            ))
          ) : paginated.length > 0 ? (
            paginated.map((item) => {
              const locked = isClosedOpportunity(item.estado);
              const alert = getVigenciaAlert(item.vigencia, item.estado);
              const stateSurface = getOpportunityStateSurfaceClass(item);

              return (
                <article key={item.id} className={`min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 p-4 shadow-sm transition hover:border-blue-200 hover:shadow-md dark:border-slate-800 ${stateSurface} ${alert.rowClass}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 max-w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <TipoBadge tipo={item.tipo} />
                        {item.esNueva && isAvailableOpportunity(item) && (
                          <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                            Nueva
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 line-clamp-2 break-words text-sm font-bold text-slate-900 dark:text-white">
                        {item.requerimiento}
                      </h3>
                      <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-300" title={item.empresa}>
                        {item.empresa}
                      </p>
                    </div>
                    <EstadoBadge estado={item.estado} label={getOportunidadEstadoLabel(item)} />
                  </div>

                  <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 text-xs text-slate-500 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="font-semibold uppercase tracking-wide">Categoria</p>
                      <p className="mt-1 font-bold text-slate-800 dark:text-slate-100">{item.categoria}</p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="font-semibold uppercase tracking-wide">Ejecutivo</p>
                      <p className="mt-1 truncate font-bold text-slate-800 dark:text-slate-100" title={item.ejecutivo.nombre}>
                        {item.ejecutivo.nombre === "Sin ejecutivo" ? "Sin asignar" : item.ejecutivo.nombre}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="font-semibold uppercase tracking-wide">Vigencia</p>
                      <p className="mt-1 font-bold text-slate-800 dark:text-slate-100">{formatDateTime(item.vigencia)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <p className="font-semibold uppercase tracking-wide">Tiempo restante</p>
                      <p className={`mt-1 font-bold ${alert.textClass}`}>{formatRemainingTime(item.vigencia, item.estado)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <IconButton title="Ver detalle" onClick={() => setSelectedId(item.id)}><Eye size={17} /></IconButton>
                    {(isSalesRole || currentRole === "SUPERADMIN") && isAvailableOpportunity(item) && (
                      <button
                        type="button"
                        disabled={Boolean(assigningOpportunityId)}
                        onClick={() => void handleAssignToMe(item)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {assigningOpportunityId === item.id && <Loader2 size={14} className="animate-spin" />}
                        {assigningOpportunityId === item.id ? "Asignando" : "Asignarme"}
                      </button>
                    )}
                    {canReleaseOpportunity(item) && item.estado === "en_atencion" && (
                      <button
                        type="button"
                        title="Liberar"
                        onClick={() => openReleaseModal(item)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                      >
                        <LockOpen size={16} />
                        Liberar
                      </button>
                    )}
                    {isOpportunityCreator(item) && (
                      <IconButton
                        title={locked ? "Registro bloqueado" : "Editar"}
                        disabled={locked || editingLoadingId === item.id}
                        onClick={() => void handleEditOpportunity(item)}
                      >
                        {editingLoadingId === item.id ? <Loader2 size={17} className="animate-spin" /> : <Pencil size={17} />}
                      </IconButton>
                    )}
                    {canDeleteOpportunity(item) && (
                      <IconButton
                        title={locked ? "Registro bloqueado" : "Eliminar"}
                        disabled={locked || deletingOpportunityId === item.id}
                        danger
                        onClick={() => void handleDelete(item)}
                      >
                        {deletingOpportunityId === item.id ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                      </IconButton>
                    )}
                    {currentRole === "LICITACIONES" && item.estado === "atendido" && (
                      <IconButton title="Marcar como perdida" danger onClick={() => void changeEstado(item, "perdida")}>
                        <XCircle size={17} />
                      </IconButton>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No se encontraron oportunidades.
            </div>
          )}
        </div>
        <div className={`${viewMode === "cards" ? "hidden" : "hidden overflow-x-auto xl:block"}`}>
          <table className="min-w-[1180px] w-full">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide dark:border-slate-800 dark:bg-slate-900">
              <tr>
                <Th>Tipo</Th>
                <Th>{sortButton("empresa")}</Th>
                <Th>Requerimiento</Th>
                <Th>Categoria</Th>
                <Th>{sortButton("creadoEn")}</Th>
                <Th>{sortButton("estado")}</Th>
                <Th>Ejecutivo</Th>
                <Th className="min-w-[150px]">{sortButton("vigencia")}</Th>
                <Th>Tiempo restante</Th>
                <Th className="sticky right-0 z-20 w-[148px] min-w-[148px] bg-slate-50 shadow-[-10px_0_18px_-18px_rgba(15,23,42,0.7)] dark:bg-slate-900">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {isInitialLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index} className="border-b border-slate-100 dark:border-slate-800">
                    <td colSpan={10} className="px-5 py-4">
                      <div className="h-8 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
                    </td>
                  </tr>
                ))
              ) : paginated.length > 0 ? (
                paginated.map((item) => {
                  const locked = isClosedOpportunity(item.estado);
                  const alert = getVigenciaAlert(item.vigencia, item.estado);
                  const stateSurface = getOpportunityStateSurfaceClass(item);

                  return (
                    <tr key={item.id} className={`border-l-4 ${alert.rowClass} ${stateSurface} border-b border-slate-100 transition hover:bg-blue-50/40 dark:border-b-slate-800 dark:hover:bg-slate-900`}>
                      <Td><TipoBadge tipo={item.tipo} /></Td>
                      <Td><span className="font-semibold text-slate-900 dark:text-white">{item.empresa}</span></Td>
                      <Td><span className="block max-w-[260px] truncate text-slate-600 dark:text-slate-300" title={item.requerimiento}>{item.requerimiento}</span></Td>
                      <Td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{item.categoria}</span>
                          {item.esNueva && isAvailableOpportunity(item) && (
                            <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                              Nueva
                            </span>
                          )}
                        </div>
                      </Td>
                      <Td>{formatDateTime(item.creadoEn)}</Td>
                      <Td>
                        <EstadoBadge estado={item.estado} label={getOportunidadEstadoLabel(item)} />
                      </Td>
                      <Td>
                        <div className="max-w-[170px]">
                          <span className="block truncate font-semibold text-slate-800 dark:text-slate-100" title={item.ejecutivo.nombre}>
                            {["en_atencion", "cotizacion_generada", "atendido"].includes(item.estado)
                              ? item.ejecutivo.nombre
                              : item.ejecutivo.nombre === "Sin ejecutivo" ? "Sin asignar" : item.ejecutivo.nombre}
                          </span>
                          {item.estado === "en_atencion" && (
                            <span className="mt-1 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              En atencion
                            </span>
                          )}
                        </div>
                      </Td>
                      <Td className="min-w-[150px] font-semibold text-slate-700 dark:text-slate-200">{formatDateTime(item.vigencia)}</Td>
                      <Td>
                        <div className="space-y-1">
                          <VigenciaBadge vigencia={item.vigencia} estado={item.estado} />
                          <p className={`text-xs font-semibold ${alert.textClass}`}>{formatRemainingTime(item.vigencia, item.estado)}</p>
                        </div>
                      </Td>
                      <Td className={`sticky right-0 z-10 w-[148px] min-w-[148px] border-l border-slate-100 shadow-[-10px_0_18px_-18px_rgba(15,23,42,0.7)] dark:border-slate-800 ${stateSurface}`}>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <IconButton title="Ver detalle" onClick={() => setSelectedId(item.id)}><Eye size={17} /></IconButton>
                          {(isSalesRole || currentRole === "SUPERADMIN") && isAvailableOpportunity(item) && (
                            <button
                              type="button"
                              disabled={Boolean(assigningOpportunityId)}
                              onClick={() => void handleAssignToMe(item)}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {assigningOpportunityId === item.id && <Loader2 size={14} className="animate-spin" />}
                              {assigningOpportunityId === item.id ? "Asignando" : "Asignarme"}
                            </button>
                          )}
                          {canReleaseOpportunity(item) && item.estado === "en_atencion" && (
                            <button
                              type="button"
                              title="Liberar"
                              onClick={() => openReleaseModal(item)}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                            >
                              <LockOpen size={16} />
                              Liberar
                            </button>
                          )}
                          {isOpportunityCreator(item) && (
                            <IconButton
                              title={locked ? "Registro bloqueado" : "Editar"}
                              disabled={locked || editingLoadingId === item.id}
                              onClick={() => void handleEditOpportunity(item)}
                            >
                              {editingLoadingId === item.id ? <Loader2 size={17} className="animate-spin" /> : <Pencil size={17} />}
                            </IconButton>
                          )}
                          {canDeleteOpportunity(item) && (
                            <IconButton
                              title={locked ? "Registro bloqueado" : "Eliminar"}
                              disabled={locked || deletingOpportunityId === item.id}
                              danger
                              onClick={() => void handleDelete(item)}
                            >
                              {deletingOpportunityId === item.id ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                            </IconButton>
                          )}
                          {currentRole === "LICITACIONES" && item.estado === "atendido" && (
                            <IconButton
                              title="Marcar como perdida"
                              danger
                              onClick={() => void changeEstado(item, "perdida")}
                            >
                              <XCircle size={17} />
                            </IconButton>
                          )}
                          {item.estado === "vencida" && <AlertTriangle className="h-4 w-4 text-red-600" />}
                        </div>
                      </Td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-slate-500">
                    No se encontraron oportunidades.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/30 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-slate-400">
            <span>Mostrando {paginated.length} de {filteredOpportunities.length}</span>
            <PageSizeSelect value={itemsPerPage} onChange={(value) => { setItemsPerPage(value); setCurrentPage(1); }} />
          </div>
          {totalPages > 1 && (
            <div className="flex flex-wrap gap-2">
              {paginationItems.map((item) =>
                typeof item === "number" ? (
                  <button key={item} type="button" onClick={() => setCurrentPage(item)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${currentPage === item ? "bg-blue-600 text-white" : "border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"}`}>
                    {item}
                  </button>
                ) : (
                  <span key={item} className="px-2 py-2 text-slate-400">...</span>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <OportunidadFormModal
        open={modalOpen}
        opportunity={editing}
        initialTipo={newOpportunityType}
        userName={userName}
        onClose={() => { setModalOpen(false); setEditing(null); }}
        onSubmit={handleSave}
      />

      <OportunidadDetailDrawer
        opportunity={selected}
        onClose={() => setSelectedId(null)}
        onAddComment={(comment) => void handleAddComment(comment)}
        commenting={commentingOpportunity}
        onGenerateQuote={() => void handleGenerateQuote()}
        canManageOpportunity={Boolean(selected && canManageOpportunityQuote(selected))}
        onMarkQuoteDone={() => void handleMarkQuoteDone()}
        onReleaseOpportunity={() => {
          if (selected) openReleaseModal(selected);
        }}
        onFinalizeOpportunity={(estado) => {
          if (selected) void changeEstado(selected, estado);
        }}
        finalizingOpportunity={Boolean(selected && changingEstadoId === selected.id)}
        canCloseOpportunity={Boolean(selected && (isLicitacionesRole || currentRole === "SUPERADMIN") && hasPermission("licitaciones.editar") && selected.tipo === "licitacion")}
        closingOpportunity={Boolean(selected && changingEstadoId === selected.id)}
        onCloseOpportunity={(reason) => {
          if (selected) void closeOpportunityByManager(selected, reason);
        }}
        canMarkProposalPresented={Boolean(selected && canMarkProposalPresented(selected))}
        presentingProposal={Boolean(selected && presentingProposalId === selected.id)}
        onMarkProposalPresented={(file) => void handleMarkProposalPresented(file)}
        canDownloadQuotePdf={
          hasPermission("licitaciones.cotizaciones_pdf") ||
          hasPermission("licitaciones.cotizaciones") ||
          hasPermission("licitaciones") ||
          currentRole === "SUPERADMIN"
        }
        downloadingQuoteId={downloadingQuoteId}
        onDownloadQuotePdf={(cotizacionId) => void handleDownloadQuotePdf(cotizacionId)}
        canOpenQuote={canOpenCotizaciones}
        onOpenQuote={(cotizacionId) => navigate(`/cotizaciones/${cotizacionId}/view`)}
        loadingDetails={selectedLoading}
        canUploadFile={Boolean(selected && hasPermission("licitaciones.archivos") && !isClosedOpportunity(selected.estado) && (
          isOpportunityCreator(selected) ||
          Number(selected.asignadoA ?? selected.ejecutivo?.id ?? 0) === Number(user?.id) ||
          currentRole === "SUPERADMIN"
        ))}
        uploadingFile={uploadingOpportunityFile}
        onUploadFile={(file) => void handleUploadOpportunityFile(file)}
        deletingFileId={deletingOpportunityFileId}
        canDeleteFile={(file) => hasPermission("licitaciones.archivos") && isCreatedByCurrentUser(file.creadoPor)}
        onDeleteFile={(file) => void handleDeleteOpportunityFile(file)}
        unlinkingQuoteId={unlinkingQuoteId}
        canUnlinkQuote={(relacionId) => {
          const quote = selected?.cotizaciones.find((item) => item.id === relacionId);
          const quoteEstado = normalizeText(quote?.estado || "");
          const isDraftOnExpiredOpportunity = Boolean(
            selected?.estado === "vencida" && quoteEstado.includes("borrador")
          );
          const isAssignedExecutive = Boolean(
            selected && Number(selected.asignadoA ?? selected.ejecutivo?.id ?? 0) === Number(user?.id)
          );

          return Boolean(
            quote &&
              hasPermission("licitaciones.cotizaciones") &&
              ["vinculada", "generada"].includes(quote.origen || "vinculada") &&
              (currentRole === "SUPERADMIN" ||
                isCreatedByCurrentUser(quote.creadoPor, quote.creadoPorId) ||
                (isDraftOnExpiredOpportunity && isAssignedExecutive))
          );
        }}
        onUnlinkQuote={(relacionId) => void handleUnlinkQuote(relacionId)}
        canAssignToMe={Boolean(selected && hasPermission("licitaciones.asignar") && (isSalesRole || currentRole === "SUPERADMIN") && isAvailableOpportunity(selected))}
        assigningToMe={Boolean(selected && assigningOpportunityId === selected.id)}
        onAssignToMe={() => {
          if (selected) void handleAssignToMe(selected);
        }}
      />

      {quoteLinkModalOpen && selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Vincular cotizacion existente</h3>
                  <p className="mt-1 text-sm text-slate-500">Selecciona la cotizacion que corresponde a {selected.empresa}.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteLinkModalOpen(false)}
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900"
                  title="Cerrar"
                >
                  ×
                </button>
              </div>
              <div className="relative mt-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={quoteLinkSearch}
                  onChange={(event) => setQuoteLinkSearch(event.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  placeholder="Buscar por numero, cliente o titulo"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {quoteLinkLoading ? (
                <div className="rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800">
                  Buscando cotizaciones...
                </div>
              ) : quoteLinkOptions.length > 0 ? (
                <div className="space-y-2">
                  {quoteLinkOptions.map((cotizacion) => {
                    const cotizacionData = cotizacion as any;
                    const clienteNombre = cotizacion.cliente?.nombre || cotizacionData.cliente_nombre || "Sin cliente";
                    const estadoNombre = cotizacionData.estadoCotizacion?.nombre || cotizacionData.estado_cotizacion?.nombre || "Sin estado";
                    const total = Number(cotizacion.total || 0);
                    const moneda = cotizacionData.moneda?.simbolo || cotizacionData.simbolo_moneda || "";

                    return (
                      <label
                        key={cotizacion.id}
                        className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${
                          Number(quoteLinkSelectedId) === Number(cotizacion.id)
                            ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                            : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                        }`}
                      >
                        <input
                          type="radio"
                          name="cotizacion-link"
                          checked={Number(quoteLinkSelectedId) === Number(cotizacion.id)}
                          onChange={() => setQuoteLinkSelectedId(Number(cotizacion.id))}
                          className="mt-1"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-slate-900 dark:text-white">
                            {cotizacion.numero || `#${cotizacion.id}`} - {cotizacion.titulo || "Sin titulo"}
                          </span>
                          <span className="mt-1 block text-sm text-slate-500">
                            {clienteNombre} · {estadoNombre} · {moneda} {total.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800">
                  No se encontraron cotizaciones con ese criterio.
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setQuoteLinkModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleLinkExistingQuote()}
                disabled={!quoteLinkSelectedId || linkingQuote}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {linkingQuote && <Loader2 size={16} className="animate-spin" />}
                {linkingQuote ? "Vinculando..." : "Vincular cotizacion"}
              </button>
            </div>
          </div>
        </div>
      )}

      {lossModalOpen && lossTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Resultado: Perdida</h3>
                <p className="mt-1 text-sm text-slate-500">Registra el motivo, las observaciones del cliente y un documento si aplica.</p>
              </div>
              <button type="button" onClick={() => { setLossModalOpen(false); setLossTarget(null); setLossReason(""); setLossObservations(""); setLossFile(null); setLossError(""); }} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900">✕</button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor="loss-reason">Motivo de la pérdida</label>
                <select id="loss-reason" value={lossReason} onChange={(event) => { setLossReason(event.target.value); if (lossError) setLossError(""); }} className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                  <option value="">Selecciona un motivo</option>
                  {MOTIVOS_PERDIDA.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
                </select>
              </div>

              <div>
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor="loss-observations">Observaciones de la entidad o cliente</label>
                <textarea id="loss-observations" value={lossObservations} onChange={(event) => setLossObservations(event.target.value)} rows={4} className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Describe las observaciones que recibió la entidad o el cliente." />
              </div>

              <div>
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor="loss-file">Adjuntar documento de observaciones</label>
                <input id="loss-file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={(event) => setLossFile(event.target.files?.[0] || null)} className="mt-2 block w-full text-sm text-slate-600 file:mr-3 file:rounded-full file:border-0 file:bg-amber-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-amber-700 dark:text-slate-300" />
                {lossFile && <p className="mt-2 text-sm text-slate-500">Archivo listo: {lossFile.name}</p>}
              </div>

              {lossError && <p className="text-sm font-medium text-amber-600">{lossError}</p>}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => { setLossModalOpen(false); setLossTarget(null); setLossReason(""); setLossObservations(""); setLossFile(null); setLossError(""); }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900">
                Cancelar
              </button>
              <button type="button" onClick={() => void submitLoss()} disabled={submittingLoss} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60">
                {submittingLoss && <Loader2 size={16} className="animate-spin" />}
                {submittingLoss ? "Guardando..." : "Guardar resultado"}
              </button>
            </div>
          </div>
        </div>
      )}

      {releaseModalOpen && releaseTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Liberar</h3>
                <p className="mt-1 text-sm text-slate-500">Explica por qué se libera esta oportunidad y vuelve a quedar disponible.</p>
              </div>
              <button type="button" onClick={() => { setReleaseModalOpen(false); setReleaseTarget(null); setReleaseReason(""); setReleaseError(""); }} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900">✕</button>
            </div>

            <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor="release-reason-modal">
              Motivo obligatorio
            </label>
            <textarea
              id="release-reason-modal"
              value={releaseReason}
              onChange={(event) => {
                setReleaseReason(event.target.value);
                if (releaseError) setReleaseError("");
              }}
              rows={5}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              placeholder="Ejemplo: No encontré proveedor, no contamos con stock, no manejo esta línea de productos, especificaciones demasiado técnicas, otro..."
            />

            <div className="mt-3 flex flex-wrap gap-2">
              {[
                "No encontré proveedor.",
                "No contamos con stock.",
                "No manejo esta línea de productos.",
                "Especificaciones demasiado técnicas.",
                "Otro.",
              ].map((example) => (
                <button key={example} type="button" onClick={() => setReleaseReason(example)} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900">
                  {example}
                </button>
              ))}
            </div>

            {releaseError && <p className="mt-3 text-sm font-medium text-amber-600">{releaseError}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => { setReleaseModalOpen(false); setReleaseTarget(null); setReleaseReason(""); setReleaseError(""); }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900">
                Cancelar
              </button>
              <button type="button" onClick={() => void handleReleaseQuote(releaseTarget, releaseReason)} disabled={releasingQuote} className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60">
                {releasingQuote && <Loader2 size={16} className="animate-spin" />}
                Confirmar liberación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Th({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <th className={`px-5 py-4 text-left text-sm font-semibold text-slate-600 dark:text-slate-300 ${className}`}>{children}</th>;
}

function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-5 py-4 align-middle text-sm text-slate-600 dark:text-slate-300 ${className}`}>{children}</td>;
}

function IconButton({
  children,
  title,
  disabled,
  danger,
  onClick,
}: {
  children: ReactNode;
  title: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "bg-red-50 text-red-600 hover:bg-red-100"
          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}
