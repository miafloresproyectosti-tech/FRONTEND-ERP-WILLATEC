import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  Calendar,
  FileText,
  ShoppingCart,
  ClipboardCheck,
  Send,
  Loader2,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  Users,
  LayoutGrid,
  List,
  Briefcase,
  Globe2,
} from "lucide-react";

import { useAuth } from "../AuthContext";
import { useNotifications } from "../NotificationContext";
import {
  deleteCotizacion,
  duplicarCotizacion,
  getCotizacionesCount,
  getCotizacionesPaginated,
  getCotizacionEjecutivos,
  getCotizacionesPendientesRevisionCount,
  type Cotizacion as ApiCotizacion,
} from "../services/cotizacion.service";
import type { User as ApiUser } from "../services/usuario.service";
import type { CotizacionEjecutivo } from "../services/cotizacion.service";
import { getOportunidades, saveOportunidad } from "../services/licitaciones.service";
import type { Oportunidad } from "../types/licitaciones";
import { formatMoney } from "../utils/formatNumber";
import { getPaginationItems } from "../utils/pagination";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import PageSizeSelect from "../components/ui/PageSizeSelect";
import { ProcessHelpButton } from "../components/capacitacion/ProcessHelpButton";

function formatCotizacionDate(value?: string | null): string {
  if (!value) return "N/A";

  const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return date.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Lima",
  });
}

interface EjecutivoOption {
  id: number;
  nombre: string;
  total: number;
  isSuperadmin?: boolean;
}

type CotizacionListItem = ApiCotizacion & {
  delegadoCotizacionId?: number | null;
  items_count?: number | null;
};

type TotalPorDestino = {
  destino: string;
  total: number;
};

type ApiErrorResponse = {
  response?: {
    data?: {
      message?: string;
    };
  };
};

type EjecutivoCotizacion = {
  id: number;
  nombres?: string;
  name?: string;
  email?: string;
  profile?: {
    nombres?: string;
    apellidos?: string;
  };
};

type EstadoResumenKey =
  | "borrador"
  | "enviada"
  | "parcialmente_aprobada"
  | "aprobada"
  | "rechazada"
  | "oc_registrada";

const ESTADO_FILTER_MAP: Record<EstadoResumenKey, number> = {
  borrador: 1,
  enviada: 2,
  parcialmente_aprobada: 3,
  aprobada: 4,
  rechazada: 5,
  oc_registrada: 6,
};

const ESTADO_FILTER_VALUES = new Set([
  "todos",
  "pendientes_revision",
  ...Object.keys(ESTADO_FILTER_MAP),
]);

const EMPTY_TOTAL_POR_ESTADO: Record<EstadoResumenKey, number> = {
  borrador: 0,
  enviada: 0,
  parcialmente_aprobada: 0,
  aprobada: 0,
  rechazada: 0,
  oc_registrada: 0,
};

const getDestinoLabel = (destino?: string | null) => {
  const value = String(destino || "").trim();

  return value || "Lima Metropolitana";
};

const getTotalesPorDestino = (cotizacion: ApiCotizacion): TotalPorDestino[] => {
  if (!cotizacion.entrega_multidestino || !cotizacion.items?.length) {
    return [];
  }

  const totals = new Map<string, number>();

  cotizacion.items.forEach((item) => {
    const destinos = item.destinos_entrega || [];

    if (destinos.length > 0) {
      destinos.forEach((destino) => {
        const destinoLabel = getDestinoLabel(destino.destino_entrega);
        const subtotal = Number(destino.subtotal ?? 0);

        totals.set(destinoLabel, (totals.get(destinoLabel) || 0) + subtotal);
      });

      return;
    }

    const destinoLabel = getDestinoLabel(item.destino_entrega);
    totals.set(destinoLabel, (totals.get(destinoLabel) || 0) + Number(item.subtotal ?? 0));
  });

  return Array.from(totals, ([destino, total]) => ({ destino, total }))
    .filter((item) => item.total > 0)
    .sort((a, b) => a.destino.localeCompare(b.destino, "es"));
};

const TotalCotizacionCell = ({
  cotizacion,
  className = "",
  compact = false,
}: {
  cotizacion: ApiCotizacion;
  className?: string;
  compact?: boolean;
}) => {
  const simbolo = Number(cotizacion.moneda_id) === 2 ? "$" : "S/";
  const totalesPorDestino = getTotalesPorDestino(cotizacion);

  if (totalesPorDestino.length === 0) {
    return (
      <div className={className}>
        {formatMoney(cotizacion.total, simbolo)}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="space-y-1.5">
        {totalesPorDestino.map((destino) => (
          <div
            key={destino.destino}
            className="flex items-center justify-between gap-3 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs dark:bg-blue-950/40"
          >
            <span className="min-w-0 truncate font-medium text-blue-900 dark:text-blue-100" title={destino.destino}>
              {destino.destino}
            </span>
            <span className="shrink-0 font-bold text-blue-700 dark:text-blue-200">
              {formatMoney(destino.total, simbolo)}
            </span>
          </div>
        ))}
      </div>
      <div className={`flex items-center justify-between gap-3 text-slate-500 dark:text-slate-400 ${compact ? "text-[11px]" : "text-xs"}`}>
        <span>Total general</span>
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {formatMoney(cotizacion.total, simbolo)}
        </span>
      </div>
    </div>
  );
};

const getApiErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as ApiErrorResponse).response;

    if (typeof response?.data?.message === "string") {
      return response.data.message;
    }
  }

  if (typeof error === "object" && error !== null && "request" in error) {
    return "No hubo respuesta del servidor. Revisa que el backend configurado en VITE_API_BASE_URL este disponible.";
  }

  return fallback;
};

export default function Cotizaciones() {
  const { user } = useAuth();
  const { addNotification, showToast } = useNotifications();
  const addNotificationRef = useRef(addNotification);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();



  const [cotizaciones, setCotizaciones] = useState<ApiCotizacion[]>([]);


  const [loading, setLoading] = useState(true);
  const cotizacionesRequestRef = useRef(0);
  const [loadingEjecutivos, setLoadingEjecutivos] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 350);
  const [filterEstado, setFilterEstado] = useState(() => {
    const estadoParam = searchParams.get("estado") || "todos";
    return ESTADO_FILTER_VALUES.has(estadoParam) ? estadoParam : "todos";
  });
  const [filterEjecutivo, setFilterEjecutivo] = useState("todos");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [ejecutivoOptions, setEjecutivoOptions] = useState<EjecutivoOption[]>([]);
  const [totalPorEstado, setTotalPorEstado] = useState<Record<EstadoResumenKey, number>>(EMPTY_TOTAL_POR_ESTADO);
  const [totalModificacionesPendientes, setTotalModificacionesPendientes] = useState(0);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCotizaciones, setTotalCotizaciones] = useState(0);
  const [paginationFrom, setPaginationFrom] = useState(0);
  const [paginationTo, setPaginationTo] = useState(0);
  const [cotizacionesLastSync, setCotizacionesLastSync] = useState<string | null>(null);
  const [cotizacionToDelete, setCotizacionToDelete] = useState<ApiCotizacion | null>(null);
  const [cotizacionForOc, setCotizacionForOc] = useState<ApiCotizacion | null>(null);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [deletingCotizacionId, setDeletingCotizacionId] = useState<number | null>(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [opportunityModalOpen, setOpportunityModalOpen] = useState(false);
  const [opportunitySearch, setOpportunitySearch] = useState("");
  const [opportunityOptions, setOpportunityOptions] = useState<Oportunidad[]>([]);
  const [loadingOpportunities, setLoadingOpportunities] = useState(false);
  const [duplicateSourceId, setDuplicateSourceId] = useState<number | null>(null);
  const [duplicatingFromOpportunity, setDuplicatingFromOpportunity] = useState(false);
  const [opportunityStatusFilter, setOpportunityStatusFilter] = useState<"todos" | "sin_atender" | "en_atencion" | "cotizacion_generada">("todos");
  const [assigningOpportunityId, setAssigningOpportunityId] = useState<string | null>(null);
  const paginationItems = getPaginationItems(currentPage, totalPages);

  useEffect(() => {
    addNotificationRef.current = addNotification;
  }, [addNotification]);

  const applyEstadoFilter = useCallback(
    (estado: string) => {
      const safeEstado = ESTADO_FILTER_VALUES.has(estado) ? estado : "todos";
      setFilterEstado(safeEstado);
      setCurrentPage(1);
      const nextParams = new URLSearchParams(searchParams);

      if (safeEstado === "todos") {
        nextParams.delete("estado");
      } else {
        nextParams.set("estado", safeEstado);
      }

      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    const estadoParam = searchParams.get("estado") || "todos";
    const safeEstado = ESTADO_FILTER_VALUES.has(estadoParam)
      ? estadoParam
      : "todos";

    if (safeEstado !== filterEstado) {
      setFilterEstado(safeEstado);
      setCurrentPage(1);
    }
  }, [filterEstado, searchParams]);

  const loadCotizaciones = useCallback(async () => {
    const requestId = ++cotizacionesRequestRef.current;
    try {
      setLoading(true);
      const response = await getCotizacionesPaginated({
        page: currentPage,
        search: debouncedSearchTerm,
        perPage: itemsPerPage,
        estadoCotizacionId: ESTADO_FILTER_MAP[filterEstado as EstadoResumenKey],
        pendienteRevision: filterEstado === "pendientes_revision",
        ejecutivoId: filterEjecutivo === "todos" ? undefined : Number(filterEjecutivo),
        fechaDesde,
        fechaHasta,
      });
      if (requestId !== cotizacionesRequestRef.current) return;
      setCotizaciones(response.data || []);
      setTotalPages(response.last_page || 1);
      setTotalCotizaciones(response.total || 0);
      setPaginationFrom(response.from || 0);
      setPaginationTo(response.to || 0);
      setCotizacionesLastSync(new Date().toISOString());
    } catch (error) {
      console.error('Error al cargar cotizaciones:', error);
      addNotificationRef.current({
        title: 'Error al cargar cotizaciones',
        description: getApiErrorMessage(error, 'Verifica tu conexion e intenta de nuevo'),
        type: 'warning',
        icon: 'MessageCircle',
        route: '/cotizaciones',
      });
    } finally {
      if (requestId === cotizacionesRequestRef.current) setLoading(false);
    }
  }, [currentPage, debouncedSearchTerm, fechaDesde, fechaHasta, filterEjecutivo, filterEstado, itemsPerPage]);

  const paginatedCotizaciones = cotizaciones;
  const userRole = user?.role?.toUpperCase();
  const canReviewCotizaciones = userRole === "SUPERADMIN" || userRole === "ADMIN";
  const canCreateCotizacion = userRole === "SUPERADMIN" || userRole === "VENTAS";

  const openNewCotizacionFlow = async () => {
    setOpportunityModalOpen(true);
    setOpportunitySearch("");
    setOpportunityStatusFilter("todos");
    try {
      setLoadingOpportunities(true);
      setOpportunityOptions(await getOportunidades());
    } catch {
      setOpportunityOptions([]);
      addNotificationRef.current({
        title: "No se pudieron cargar las oportunidades",
        description: "Puedes registrarla directamente desde este selector.",
        type: "warning",
        icon: "Package",
        route: "/cotizaciones",
      });
    } finally {
      setLoadingOpportunities(false);
    }
  };

  useEffect(() => {
    const duplicateParam = searchParams.get("duplicar");
    const sourceId = duplicateParam ? Number(duplicateParam) : 0;

    if (!Number.isInteger(sourceId) || sourceId <= 0) {
      setDuplicateSourceId(null);
      return;
    }

    setDuplicateSourceId(sourceId);
    void openNewCotizacionFlow();
  }, [searchParams]);

  const startCotizacionFromOpportunity = async (opportunity: Oportunidad) => {
    let selectedOpportunity = opportunity;
    const assignedUserId = Number(opportunity.asignadoA ?? opportunity.ejecutivo?.id ?? 0);

    if (opportunity.estado === "sin_atender" && assignedUserId === 0) {
      if (!user?.id) return;

      const now = new Date().toISOString();
      setAssigningOpportunityId(opportunity.id);

      try {
        selectedOpportunity = await saveOportunidad({
          ...opportunity,
          ejecutivo: {
            id: user.id,
            nombre: user.name,
            email: user.email,
          },
          asignadoA: user.id,
          asignadoEn: now,
          asignadoPor: user.name,
          esNueva: false,
          estado: "en_atencion",
          modificadoEn: now,
          modificadoPor: user.name,
          historial: [
            {
              id: `hist-${Date.now()}`,
              fecha: now,
              usuario: user.name,
              tipo: "responsable",
              descripcion: `Oportunidad asignada a ${user.name}.`,
            },
            ...opportunity.historial,
          ],
        });
      } catch {
        addNotificationRef.current({
          title: "No se pudo asignar la oportunidad",
          description: "La cotización no se abrió para evitar un vínculo con otro usuario.",
          type: "warning",
          icon: "UserCheck",
          route: "/cotizaciones",
        });
        return;
      } finally {
        setAssigningOpportunityId(null);
      }
    }

    if (duplicateSourceId) {
      setDuplicatingFromOpportunity(true);
      try {
        const duplicada = await duplicarCotizacion(duplicateSourceId, selectedOpportunity.id);
        showToast({
          title: "Cotización duplicada",
          description: `${duplicada.numero} fue creada en borrador y enlazada a la oportunidad seleccionada.`,
          type: "success",
          duration: 5000,
        } as any);
        setOpportunityModalOpen(false);
        setDuplicateSourceId(null);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("duplicar");
        setSearchParams(nextParams, { replace: true });
        navigate(`/cotizaciones/${duplicada.id}/edit`);
      } catch (error: any) {
        showToast({
          title: "No se pudo duplicar la cotización",
          description: error?.response?.data?.message || "Ocurrió un error al crear la copia.",
          type: "error",
          duration: 5000,
        } as any);
      } finally {
        setDuplicatingFromOpportunity(false);
      }
      return;
    }

    const params = new URLSearchParams({
      oportunidad_id: selectedOpportunity.id,
      oportunidad_tipo: selectedOpportunity.tipo,
      oportunidad_empresa: selectedOpportunity.empresa,
      oportunidad_requerimiento: selectedOpportunity.requerimiento,
      oportunidad_vigencia: selectedOpportunity.vigencia,
      oportunidad_categoria: selectedOpportunity.categoria || "",
      oportunidad_forma_pago: selectedOpportunity.formaPago || "",
      oportunidad_destino_entrega: selectedOpportunity.destinoEntrega || "",
      oportunidad_observacion: selectedOpportunity.observacion || "",
      oportunidad_comentarios: selectedOpportunity.comentariosGenerales || "",
      oportunidad_wherex_id: selectedOpportunity.wherexId || "",
      oportunidad_wherex_url: selectedOpportunity.wherexUrl || "",
    });
    setOpportunityModalOpen(false);
    navigate(`/cotizaciones/new?${params.toString()}`);
  };

  const closeOpportunityModal = () => {
    setOpportunityModalOpen(false);
    if (duplicateSourceId) {
      setDuplicateSourceId(null);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("duplicar");
      setSearchParams(nextParams, { replace: true });
    }
  };

  const filteredOpportunityOptions = opportunityOptions.filter((opportunity) => {
    const assignedUserId = Number(opportunity.asignadoA ?? opportunity.ejecutivo?.id ?? 0);
    const currentUserId = Number(user?.id || 0);
    const isSelectableState = ["sin_atender", "en_atencion"].includes(opportunity.estado)
      || (opportunity.tipo === "privado" && opportunity.estado === "cotizacion_generada");
    const isAvailableOpportunity = opportunity.estado === "sin_atender" && assignedUserId === 0;
    const isAssignedToCurrentUser = currentUserId > 0 && assignedUserId === currentUserId;

    // Solo se puede iniciar una cotización desde una oportunidad abierta y vigente.
    if (!isSelectableState || (!isAvailableOpportunity && !isAssignedToCurrentUser)) {
      return false;
    }

    if (opportunityStatusFilter !== "todos" && opportunity.estado !== opportunityStatusFilter) {
      return false;
    }

    const query = opportunitySearch.trim().toLowerCase();
    if (!query) return true;
    return [opportunity.empresa, opportunity.requerimiento, opportunity.tipo, opportunity.cotizacionNumero]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });

  const opportunityStatusLabel = (estado: Oportunidad["estado"]) => ({
    sin_atender: "Sin atender",
    en_atencion: "En atención",
    cotizacion_generada: "Cotización generada",
  } as Record<string, string>)[estado] || estado.replaceAll("_", " ");

  const opportunityStatusClass = (estado: Oportunidad["estado"]) => ({
    sin_atender: "border-amber-200 bg-amber-50 text-amber-700",
    en_atencion: "border-blue-200 bg-blue-50 text-blue-700",
    cotizacion_generada: "border-violet-200 bg-violet-50 text-violet-700",
  } as Record<string, string>)[estado] || "border-slate-200 bg-slate-50 text-slate-600";
  const canCreateOcForAnyCotizacion = ["SUPERADMIN", "ADMIN", "CONTABILIDAD"].includes(userRole || "");

  // ✅ BADGES
  const getEstadoBadge = (estadoId: number) => {
    const styles: Record<number, string> = {
      1: "bg-gray-100 text-gray-700",
      2: "bg-blue-100 text-blue-700",
      3: "bg-green-100 text-green-700",
      4: "bg-yellow-100 text-yellow-700",
      5: "bg-red-100 text-red-700",
      6: "bg-emerald-100 text-emerald-700",
    };

    const labels: Record<number, string> = {
      1: "Borrador",
      2: "Enviada",
      3: "Parcialmente aprobada",
      4: "Aprobada",
      5: "Rechazada",
      6: "OC_Registrada",
    };

    return {
      style: styles[estadoId] || styles[1],
      label: labels[estadoId] || labels[1],
    };
  };

  const getEjecutivoNombre = useCallback((cotizacion: ApiCotizacion) => {
    const ejecutivo = (cotizacion.user || cotizacion.usuario) as EjecutivoCotizacion | undefined;
    const nombres = ejecutivo?.profile?.nombres || ejecutivo?.nombres || ejecutivo?.name;
    const apellidos = ejecutivo?.profile?.apellidos;

    if (nombres) {
      return `${nombres}${apellidos ? ` ${apellidos}` : ''}`;
    }

    return cotizacion.user_id ? `Usuario #${cotizacion.user_id}` : 'N/A';
  }, []);

  const getApiUserNombre = useCallback((apiUser: Pick<ApiUser, "nombres" | "apellidos" | "email" | "id">) => {
    const nombres = apiUser.nombres || "";
    const apellidos = apiUser.apellidos || "";
    const nombreCompleto = `${nombres} ${apellidos}`.trim();

    return nombreCompleto || apiUser.email || `Usuario #${apiUser.id}`;
  }, []);

  const isCotizacionExecutiveUser = useCallback((apiUser: { roles?: Array<{ name: string }> }) => {
    const roleNames = (apiUser.roles || []).map((role) => role.name.toUpperCase());

    return roleNames.length === 0 || roleNames.some((roleName) => ["VENTAS", "SUPERADMIN"].includes(roleName));
  }, []);

  const ejecutivoResumenOptions = ejecutivoOptions.slice(0, 6);
  const superadminResumenOptions = ejecutivoOptions.filter(
    (ejecutivo) =>
      ejecutivo.isSuperadmin &&
      !ejecutivoResumenOptions.some((visibleEjecutivo) => visibleEjecutivo.id === ejecutivo.id)
  );
  const visibleEjecutivoResumenOptions = [...ejecutivoResumenOptions, ...superadminResumenOptions];

  const loadEjecutivosResumen = useCallback(async (force = false) => {
    try {
      setLoadingEjecutivos(true);
      const users: CotizacionEjecutivo[] = await getCotizacionEjecutivos();
      const cotizacionExecutiveUsers = users.filter(
        (apiUser) => apiUser.activo !== false && isCotizacionExecutiveUser(apiUser)
      );

      const baseOptions = cotizacionExecutiveUsers.map((apiUser) => {
        const roleNames = (apiUser.roles || []).map((role) => role.name.toUpperCase());

        return {
          id: apiUser.id,
          nombre: getApiUserNombre(apiUser),
          total: 0,
          isSuperadmin: roleNames.includes("SUPERADMIN"),
        };
      });

      // Muestra el catálogo en cuanto llega; los totales se actualizan en segundo plano.
      setEjecutivoOptions(baseOptions);

      const resumen = await Promise.all(
        cotizacionExecutiveUsers.map(async (apiUser) => {
          const roleNames = (apiUser.roles || []).map((role) => role.name.toUpperCase());
          const total = await getCotizacionesCount({
            search: debouncedSearchTerm,
            estadoCotizacionId: ESTADO_FILTER_MAP[filterEstado as EstadoResumenKey],
            pendienteRevision: filterEstado === "pendientes_revision",
            ejecutivoId: apiUser.id,
            fechaDesde,
            fechaHasta,
          }, { force }).catch((error) => {
            console.warn(`No se pudo calcular el total del ejecutivo ${apiUser.id}:`, error);
            return 0;
          });

          return {
            id: apiUser.id,
            nombre: getApiUserNombre(apiUser),
            total,
            isSuperadmin: roleNames.includes("SUPERADMIN"),
          };
        })
      );

      setEjecutivoOptions(
        resumen
          .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre))
      );
    } catch (error) {
      console.warn("Error al cargar resumen de ejecutivos:", error);
      // Conserva el último catálogo visible si falla una actualización secundaria.
    } finally {
      setLoadingEjecutivos(false);
    }
  }, [debouncedSearchTerm, fechaDesde, fechaHasta, filterEstado, getApiUserNombre, isCotizacionExecutiveUser]);

  const loadResumenEstados = useCallback(async (force = false) => {
    try {
      const ejecutivoId = filterEjecutivo === "todos" ? undefined : Number(filterEjecutivo);
      const [resumen, modificacionesPendientes] = await Promise.all([
        Promise.all(
        Object.entries(ESTADO_FILTER_MAP).map(async ([key, estadoCotizacionId]) => {
          const total = await getCotizacionesCount({
            search: debouncedSearchTerm,
            estadoCotizacionId,
            ejecutivoId,
            fechaDesde,
            fechaHasta,
          }, { force });

          return [key, total] as const;
        })
        ),
        canReviewCotizaciones
          ? getCotizacionesPendientesRevisionCount({
            search: debouncedSearchTerm,
            ejecutivoId,
            fechaDesde,
            fechaHasta,
          }, { force })
          : Promise.resolve(0),
      ]);

      setTotalPorEstado({
        ...EMPTY_TOTAL_POR_ESTADO,
        ...Object.fromEntries(resumen),
      });
      setTotalModificacionesPendientes(modificacionesPendientes);
    } catch (error) {
      console.error("Error al cargar resumen de cotizaciones por estado:", error);
    }
  }, [canReviewCotizaciones, debouncedSearchTerm, fechaDesde, fechaHasta, filterEjecutivo]);

  // Cargar cotizaciones al montar el componente
  useEffect(() => {
    void Promise.resolve().then(() => loadCotizaciones());
  }, [loadCotizaciones]);

  useEffect(() => {
    void Promise.resolve().then(() => loadResumenEstados());
  }, [loadResumenEstados]);

  useEffect(() => {
    void Promise.resolve().then(() => loadEjecutivosResumen());
  }, [loadEjecutivosResumen]);

  useEffect(() => {
    const refreshCotizacionesData = () => {
      void Promise.all([
        loadCotizaciones(),
        loadResumenEstados(true),
        loadEjecutivosResumen(true),
      ]);
    };

    const handleGlobalRefresh = (event: Event) => {
      const source = (event as CustomEvent<{ source?: string }>).detail?.source;

      if (source !== "manual") return;

      refreshCotizacionesData();
    };

    const handleCotizacionNotification = () => refreshCotizacionesData();

    window.addEventListener("erp:refreshed", handleGlobalRefresh);
    window.addEventListener("erp:cotizacion-notification", handleCotizacionNotification);

    return () => {
      window.removeEventListener("erp:refreshed", handleGlobalRefresh);
      window.removeEventListener("erp:cotizacion-notification", handleCotizacionNotification);
    };
  }, [loadCotizaciones, loadResumenEstados, loadEjecutivosResumen]);

  const getSimboloMoneda = (cotizacion: ApiCotizacion) => {
    return Number(cotizacion.moneda_id) === 2 ? "$" : "S/";
  };

  const porRevisar = totalPorEstado.enviada + totalModificacionesPendientes;

  const selectedEjecutivo = ejecutivoOptions.find((ejecutivo) => String(ejecutivo.id) === filterEjecutivo);

  const closeDeleteModal = () => {
    if (deletingCotizacionId) return;
    setCotizacionToDelete(null);
    setDeleteConfirmationText("");
  };

  const handleDeleteCotizacion = async () => {
    if (!cotizacionToDelete) return;

    const cotizacionId = Number(cotizacionToDelete.id);
    setDeletingCotizacionId(cotizacionId);

    try {
      await deleteCotizacion(cotizacionId);
      setCotizaciones((prev) => prev.filter((cotizacion) => Number(cotizacion.id) !== cotizacionId));
      addNotification({
        title: "Cotización eliminada",
        description: `La cotización ${cotizacionToDelete.numero} fue eliminada correctamente`,
        type: "success",
        icon: "CheckCircle",
        route: "/cotizaciones",
      });
      setCotizacionToDelete(null);
      setDeleteConfirmationText("");
    } catch (error: unknown) {
      addNotification({
        title: "Error al eliminar cotización",
        description: getApiErrorMessage(error, "No se pudo eliminar la cotización"),
        type: "warning",
        icon: "MessageCircle",
        route: "/cotizaciones",
      });
    } finally {
      setDeletingCotizacionId(null);
    }
  };

  const openOrdenCompraFlow = (modo: "recibir" | "emitir") => {
    if (!cotizacionForOc) return;

    const title = modo === "recibir" ? "Registrar OC recibida" : "Emitir OC";
    navigate(`/ordenes-compra/nueva?cotizacion=${cotizacionForOc.id}&modo=${modo}`);
    addNotification({
      title,
      description: `Flujo iniciado desde cotizacion ${cotizacionForOc.numero}`,
      type: "info",
      icon: "ShoppingCart",
      route: "/ordenes-compra",
      targetRole: "SUPERADMIN",
    });
    setCotizacionForOc(null);
  };

  const cotizacionForOcEstadoId = Number(cotizacionForOc?.estado_cotizacion_id ?? 0);
  const cotizacionForOcRegistrada = cotizacionForOcEstadoId === ESTADO_FILTER_MAP.oc_registrada;


  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
            Gestion comercial
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Cotizaciones
          </h1>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gestión de cotizaciones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ProcessHelpButton processKey="cotizaciones.consultar" additionalProcessKey="cotizaciones.crear" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
          Sincronizado: {cotizacionesLastSync
            ? new Date(cotizacionesLastSync).toLocaleTimeString("es-PE", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              timeZone: "America/Lima",
            })
            : "—"}
          </p>
        </div>
      </div>

      {/* BOTÓN */}
      {canCreateCotizacion && (
        <button
          onClick={() => void openNewCotizacionFlow()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700"
        >
          <Plus size={20} />
          Nueva Cotización
        </button>
      )}

      {/* CARDS */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-l-4 border-l-slate-400 border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-slate-100 p-2.5 dark:bg-slate-900">
              <FileText className="h-5 w-5 text-slate-600 dark:text-slate-200" />
            </div>

            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Borradores
              </p>

              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                {totalPorEstado.borrador}
              </h2>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-l-4 border-l-blue-500 border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-blue-100 p-2.5 dark:bg-blue-900">
              <FileText className="h-5 w-5 text-blue-600" />
            </div>

            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Enviadas
              </p>

              <h2 className="text-2xl font-bold text-blue-600">
                {totalPorEstado.enviada}
              </h2>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-l-4 border-l-emerald-500 border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-emerald-100 p-2.5 dark:bg-emerald-900">
              <FileText className="h-5 w-5 text-emerald-600" />
            </div>

            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Aprobadas
              </p>

              <h2 className="text-2xl font-bold text-green-600">
                {totalPorEstado.aprobada}
              </h2>
            </div>
          </div>
        </div>

        {canReviewCotizaciones && (
          <div className="rounded-xl border border-l-4 border-l-amber-500 border-amber-200 bg-white p-4 shadow-sm dark:border-amber-800 dark:bg-slate-950">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-amber-100 p-2.5 dark:bg-amber-900">
                <FileText className="h-5 w-5 text-amber-600" />
              </div>

              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Por revisar
                </p>

                <h2 className="text-2xl font-bold text-yellow-600">
                  {porRevisar}
                </h2>
                {totalModificacionesPendientes > 0 && (
                  <p className="text-xs font-semibold text-yellow-700">
                    {totalModificacionesPendientes} modificacion(es)
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => applyEstadoFilter("pendientes_revision")}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 transition-colors hover:bg-amber-100"
            >
              Ver pendientes
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-indigo-100 p-2.5 dark:bg-indigo-900">
              <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-200" />
            </div>
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Cotizaciones por ejecutivo
              </p>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                {filterEjecutivo === "todos"
                  ? `${totalCotizaciones} en total`
                  : `${totalCotizaciones} de ${selectedEjecutivo?.nombre || "este ejecutivo"}`}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {visibleEjecutivoResumenOptions.length > 0 ? (
              <>
                {visibleEjecutivoResumenOptions.map((ejecutivo) => (
                  <button
                    key={ejecutivo.id}
                    type="button"
                    onClick={() => {
                      setFilterEjecutivo(String(ejecutivo.id));
                      setCurrentPage(1);
                    }}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                      filterEjecutivo === String(ejecutivo.id)
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    {ejecutivo.nombre}: {ejecutivo.total}
                  </button>
                ))}
                {loadingEjecutivos && (
                  <Loader2 size={14} className="self-center animate-spin text-indigo-600" />
                )}
              </>
            ) : loadingEjecutivos ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <Loader2 size={14} className="animate-spin" /> Calculando...
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                Sin datos de ejecutivos
              </span>
            )}
          </div>
        </div>
      </div>

      {/* TABLA */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        {/* FILTROS */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/50 sm:px-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(260px,1fr)_145px_145px_190px_190px_auto] xl:items-end">
            <label className="relative md:col-span-2 xl:col-span-2 2xl:col-span-1">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Busqueda
              </span>
              <Search className="pointer-events-none absolute left-4 top-[35px] h-4 w-4 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                placeholder="Buscar por codigo, cliente o RUC"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Desde
              <input
                type="date"
                value={fechaDesde}
                max={fechaHasta || undefined}
                onChange={(e) => {
                  setFechaDesde(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Hasta
              <input
                type="date"
                value={fechaHasta}
                min={fechaDesde || undefined}
                onChange={(e) => {
                  setFechaHasta(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Ejecutivo
              <select
                value={filterEjecutivo}
                onChange={(e) => {
                  setFilterEjecutivo(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="todos">Todos los ejecutivos</option>
                {ejecutivoOptions.map((ejecutivo) => (
                  <option key={ejecutivo.id} value={ejecutivo.id}>
                    {ejecutivo.nombre} ({ejecutivo.total})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Estado
              <select
                value={filterEstado}
                onChange={(e) => {
                  applyEstadoFilter(e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="todos">Todos los estados</option>
                {canReviewCotizaciones && (
                  <option value="pendientes_revision">Pendientes de aprobar</option>
                )}
                <option value="borrador">Borrador</option>
                <option value="enviada">Enviada</option>
                <option value="parcialmente_aprobada">Parcialmente Aprobada</option>
                <option value="aprobada">Aprobada</option>
                <option value="oc_registrada">OC_Registrada</option>
              </select>
            </label>

            <div className="inline-flex h-11 w-full rounded-xl border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900 xl:col-span-4 2xl:col-span-1 2xl:w-auto">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex h-9 flex-1 items-center justify-center rounded-lg transition xl:w-10 xl:flex-none ${viewMode === "table" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                title="Vista tabla"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={()=> setViewMode("cards")}
                className={`inline-flex h-9 flex-1 items-center justify-center rounded-lg transition xl:w-10 xl:flex-none ${viewMode === "cards" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                title="Vista tarjetas"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>

          </div>
        </div>

        <div>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={32} className="animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600">Cargando cotizaciones...</span>
            </div>
          ) : (
            <>
            <div className={`grid min-w-0 max-w-full gap-3 p-3 sm:p-4 ${viewMode === "cards" ? "md:grid-cols-2 2xl:grid-cols-3" : "lg:hidden"}`}>
              {paginatedCotizaciones.length > 0 ? (
                paginatedCotizaciones.map((cotizacion) => {
                  const cotizacionListItem = cotizacion as CotizacionListItem;
                  const estadoBadge = getEstadoBadge(cotizacion.estado_cotizacion_id);
                  const userId = Number(user?.id);
                  const cotizacionUserId = Number(cotizacion.user_id);
                  const delegadoCotizacionId = Number(
                    cotizacionListItem.delegado_cotizacion_id ?? cotizacionListItem.delegadoCotizacionId ?? 0
                  );
                  const puedeEditar =
                    Boolean(user?.id) &&
                    (cotizacionUserId === userId || delegadoCotizacionId === userId);
                  const estadoActualId = Number(cotizacion.estado_cotizacion_id);
                  const bloqueaEdicion = [
                    ESTADO_FILTER_MAP.parcialmente_aprobada,
                    ESTADO_FILTER_MAP.aprobada,
                    ESTADO_FILTER_MAP.oc_registrada,
                  ].includes(estadoActualId);
                  const puedeEditarDirecto = puedeEditar && !bloqueaEdicion;
                  const puedeGenerarOc = (puedeEditar || canCreateOcForAnyCotizacion) && [
                    ESTADO_FILTER_MAP.aprobada,
                    ESTADO_FILTER_MAP.parcialmente_aprobada,
                    ESTADO_FILTER_MAP.oc_registrada,
                  ].includes(estadoActualId);
                  const modificacionesPendientes = Number(cotizacion.modificaciones_pendientes_count || 0);

                  return (
                    <div key={cotizacion.id} className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-blue-600 dark:text-blue-300">{cotizacion.numero}</p>
                          {cotizacion.titulo && (
                            <p className="mt-1 truncate text-xs font-medium text-slate-500 dark:text-slate-400">{cotizacion.titulo}</p>
                          )}
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${estadoBadge.style}`}>
                          {estadoBadge.label}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div className="col-span-2">
                          <p className="text-xs font-semibold uppercase text-slate-400">Cliente</p>
                          <p className="mt-1 truncate font-medium text-slate-800 dark:text-slate-100">{cotizacion.cliente_nombre}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-400">Fecha</p>
                          <p className="mt-1 flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <Calendar size={14} />
                            {formatCotizacionDate(cotizacion.fecha)}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-xs font-semibold uppercase text-slate-400">Total</p>
                          <TotalCotizacionCell
                            cotizacion={cotizacion}
                            className="mt-1 font-bold text-slate-900 dark:text-slate-100"
                            compact
                          />
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-400">Ejecutivo</p>
                          <p className="mt-1 truncate text-slate-600 dark:text-slate-300">{getEjecutivoNombre(cotizacion)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-400">Items</p>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{cotizacionListItem.items_count ?? 0}</p>
                        </div>
                        <div className="col-span-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900">
                          <p className="text-xs font-semibold uppercase text-slate-400">Estado</p>
                          <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${estadoBadge.style}`}>
                            {estadoBadge.label}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-gray-100 pt-3 dark:border-slate-800">
                        <button
                          onClick={() => navigate(`/cotizaciones/${cotizacion.id}/view`)}
                          className="relative inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-slate-100 px-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          title={modificacionesPendientes > 0 ? `${modificacionesPendientes} modificacion pendiente` : "Ver detalle"}
                        >
                          <Eye size={16} />
                          Ver
                          {modificacionesPendientes > 0 && (
                            <span className="absolute right-2 top-1 min-w-[18px] rounded-full bg-red-600 px-1 text-[10px] font-bold leading-[18px] text-white">
                              {modificacionesPendientes > 9 ? "9+" : modificacionesPendientes}
                            </span>
                          )}
                        </button>

                        {puedeEditarDirecto && (
                          <button
                            onClick={() => navigate(`/cotizaciones/${cotizacion.id}/edit`)}
                            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-blue-100 px-2 text-sm font-semibold text-blue-700 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-200 dark:hover:bg-blue-800"
                          >
                            <Pencil size={16} />
                            Editar
                          </button>
                        )}

                        {puedeEditarDirecto && (
                          <button
                            onClick={() => {
                              setCotizacionToDelete(cotizacion);
                              setDeleteConfirmationText("");
                            }}
                            disabled={deletingCotizacionId === Number(cotizacion.id)}
                            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-red-100 px-2 text-sm font-semibold text-red-700 hover:bg-red-200 disabled:opacity-60"
                          >
                            {deletingCotizacionId === Number(cotizacion.id) ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                            Eliminar
                          </button>
                        )}

                        {puedeGenerarOc && (
                          <button
                            onClick={() => setCotizacionForOc(cotizacion)}
                            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-green-100 px-2 text-sm font-semibold text-green-700 hover:bg-green-200"
                          >
                            <ShoppingCart size={16} />
                            Generar OC
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center text-slate-500 dark:border-slate-800">
                  {searchTerm || fechaDesde || fechaHasta || filterEstado !== "todos" || filterEjecutivo !== "todos" ? "No se encontraron cotizaciones" : "No hay cotizaciones"}
                </div>
              )}
            </div>

            <div className={`${viewMode === "cards" ? "hidden" : "hidden overflow-x-auto lg:block"}`}>
            <table className="w-full min-w-[1120px] table-fixed">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[10%]" />
                <col className="w-[18%]" />
                <col className="w-[13%]" />
                <col className="w-[6%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[150px]" />
              </colgroup>
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                <tr>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    Código
                  </th>

                  <th className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    Fecha
                  </th>

                  <th className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    Cliente
                  </th>

                  <th className="px-6 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                    Ejecutivo
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Ítems
                  </th>

                  <th className="text-left px-6 py-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Total
                  </th>

                  <th className="text-left px-4 py-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Estado
                  </th>

                  <th className="sticky right-0 z-10 bg-gray-50 px-4 py-4 text-center text-sm font-semibold text-slate-600 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)] dark:bg-slate-900 dark:text-slate-300">
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {paginatedCotizaciones.length > 0 ? (
                  paginatedCotizaciones.map((cotizacion) => {
                    const cotizacionListItem = cotizacion as CotizacionListItem;
                    const estadoBadge = getEstadoBadge(cotizacion.estado_cotizacion_id);
                    const userId = Number(user?.id);
                    const cotizacionUserId = Number(cotizacion.user_id);
                    const delegadoCotizacionId = Number(
                      cotizacionListItem.delegado_cotizacion_id ?? cotizacionListItem.delegadoCotizacionId ?? 0
                    );
                    const puedeEditar =
                      Boolean(user?.id) &&
                      (cotizacionUserId === userId || delegadoCotizacionId === userId);
                    const estadoActualId = Number(cotizacion.estado_cotizacion_id);
                    const bloqueaEdicion = [
                      ESTADO_FILTER_MAP.parcialmente_aprobada,
                      ESTADO_FILTER_MAP.aprobada,
                      ESTADO_FILTER_MAP.oc_registrada,
                    ].includes(estadoActualId);
                    const puedeEditarDirecto = puedeEditar && !bloqueaEdicion;
                    const puedeGenerarOc = (puedeEditar || canCreateOcForAnyCotizacion) && [
                      ESTADO_FILTER_MAP.aprobada,
                      ESTADO_FILTER_MAP.parcialmente_aprobada,
                      ESTADO_FILTER_MAP.oc_registrada,
                    ].includes(estadoActualId);
                    const modificacionesPendientes = Number(cotizacion.modificaciones_pendientes_count || 0);

                    return (
                      <tr
                        key={cotizacion.id}
                        className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-900 transition"
                      >
                        <td className="px-6 py-5">
                          <div className="min-w-0">
                            <span
                              className="font-semibold text-blue-600 dark:text-blue-300"
                              title={cotizacion.titulo ? `${cotizacion.numero} - ${cotizacion.titulo}` : cotizacion.numero}
                            >
                              {cotizacion.numero}
                            </span>
                            {cotizacion.titulo && (
                              <p className="mt-1 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                                {cotizacion.titulo}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-5">
                          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <Calendar size={16} />

                            {formatCotizacionDate(cotizacion.fecha)}
                          </div>
                        </td>

                        <td className="px-6 py-5 text-slate-900 dark:text-slate-100">
                          {cotizacion.cliente_nombre}
                        </td>

                        <td className="px-6 py-5 text-slate-600 dark:text-slate-300">
                          <div className="text-sm">
                            {getEjecutivoNombre(cotizacion)}
                          </div>
                        </td>

                        <td className="px-6 py-5 text-slate-600 dark:text-slate-300">
                          {cotizacionListItem.items_count ?? 0}
                        </td>

                        <td className="px-6 py-5 align-top font-semibold text-slate-900 dark:text-slate-100">
                          <TotalCotizacionCell cotizacion={cotizacion} />
                        </td>

                        <td className="px-4 py-5">
                          <span
                            className={`inline-flex whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium ${estadoBadge.style}`}
                          >
                            {estadoBadge.label}
                          </span>
                        </td>

                        <td className="sticky right-0 bg-white px-4 py-5 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)] dark:bg-slate-950">
                          <div className="flex items-center justify-center gap-2">
                            {/* VER */}
                            <button
                              onClick={() =>
                                navigate(`/cotizaciones/${cotizacion.id}/view`)
                              }

                              className="relative w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800 transition"
                              title={modificacionesPendientes > 0 ? `${modificacionesPendientes} modificacion pendiente` : "Ver detalle"}
                            >
                              <Eye size={18} />
                              {modificacionesPendientes > 0 && (
                                <span className="absolute -right-1 -top-1 min-w-[18px] h-[18px] rounded-full bg-red-600 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white dark:ring-slate-950">
                                  {modificacionesPendientes > 9 ? "9+" : modificacionesPendientes}
                                </span>
                              )}
                            </button>

                            {/* EDITAR */}
                            {puedeEditarDirecto && (
                              <button
                              onClick={() =>
                                navigate(`/cotizaciones/${cotizacion.id}/edit`)
                              }
                              className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-200 flex items-center justify-center hover:bg-blue-200 dark:hover:bg-blue-800 transition"
                              title="Editar cotización"
                            >
                              <Pencil size={18} />
                            </button>
                            )}
                            

                            {/* ELIMINAR */}
                            {puedeEditarDirecto && (
                            <button
                              onClick={() => {
                                setCotizacionToDelete(cotizacion);
                                setDeleteConfirmationText("");
                              }}
                              disabled={deletingCotizacionId === Number(cotizacion.id)}
                              className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center hover:bg-red-200 transition disabled:opacity-60 disabled:cursor-not-allowed"
                              title="Eliminar cotización"
                            >
                              {deletingCotizacionId === Number(cotizacion.id) ? (
                                <Loader2 size={18} className="animate-spin" />
                              ) : (
                                <Trash2 size={18} />
                              )}
                            </button>
                            )}
                            

                            {/* GENERAR OC */}
                            {puedeGenerarOc && (
                              <button
                              onClick={() => setCotizacionForOc(cotizacion)}
                              className="w-10 h-10 rounded-xl bg-green-100 text-green-600 flex items-center justify-center hover:bg-green-200 transition"
                              title="Generar Orden de Compra"
                            >
                              <ShoppingCart size={18} />
                            </button>
                            )}
                            
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                      {searchTerm || fechaDesde || fechaHasta || filterEstado !== "todos" || filterEjecutivo !== "todos" ? "No se encontraron cotizaciones" : "No hay cotizaciones"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
            </>
          )}
        </div>

        {/* PAGINACIÓN */}
        {totalCotizaciones > 0 && (
          <div className="flex flex-col gap-3 border-t border-gray-200 px-6 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 text-sm text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:gap-4">
              <span>Mostrando {paginationFrom} a {paginationTo} de {totalCotizaciones} cotizaciones</span>
              <PageSizeSelect
                value={itemsPerPage}
                onChange={(value) => {
                  setItemsPerPage(value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {totalPages > 1 && <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-gray-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-900 disabled:opacity-50 disabled:cursor-not-allowed transition"
                title="Página anterior"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="flex flex-wrap items-center gap-1">
                {paginationItems.map((item) =>
                  typeof item === "number" ? (
                    <button
                      key={item}
                      onClick={() => setCurrentPage(item)}
                      className={`px-3 py-2 rounded-lg font-medium transition ${
                        currentPage === item
                          ? "bg-blue-600 text-white"
                          : "border border-gray-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-900"
                      }`}
                    >
                      {item}
                    </button>
                  ) : (
                    <span
                      key={item}
                      className="px-2 py-2 text-slate-400 select-none"
                    >
                      ...
                    </span>
                  )
                )}
              </div>

              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-gray-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-900 disabled:opacity-50 disabled:cursor-not-allowed transition"
                title="Página siguiente"
              >
                <ChevronRight size={18} />
              </button>
            </div>}
          </div>
        )}
      </div>

      {cotizacionForOc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl dark:bg-slate-950">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 p-6 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-green-100 p-2 text-green-600">
                  <ShoppingCart size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Orden de compra
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {cotizacionForOc.numero} - {cotizacionForOc.cliente_nombre || "Cliente no disponible"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCotizacionForOc(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-gray-100 hover:text-slate-600 dark:hover:bg-slate-900"
                title="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            <div className={`grid grid-cols-1 gap-3 p-6 ${cotizacionForOcRegistrada ? "" : "sm:grid-cols-2"}`}>
              {!cotizacionForOcRegistrada && (
                <button
                  type="button"
                  onClick={() => openOrdenCompraFlow("recibir")}
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-left transition hover:bg-emerald-100"
                >
                  <ClipboardCheck className="mb-3 h-7 w-7 text-emerald-600" />
                  <p className="font-bold text-emerald-900">OC recibida</p>
                  <p className="mt-1 text-sm text-emerald-700">
                    Registrar la orden enviada por el cliente.
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={() => openOrdenCompraFlow("emitir")}
                className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-left transition hover:bg-blue-100"
              >
                <Send className="mb-3 h-7 w-7 text-blue-600" />
                <p className="font-bold text-blue-900">Emitir OC</p>
                <p className="mt-1 text-sm text-blue-700">
                  Crear una orden para proveedor.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {opportunityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-blue-700">
                    <Briefcase size={19} />
                    <span className="text-xs font-bold uppercase tracking-wide">Paso obligatorio</span>
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {duplicateSourceId ? "Selecciona la oportunidad para la copia" : "Selecciona una oportunidad"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Toda cotización debe quedar enlazada a una oportunidad para mantener la trazabilidad.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeOpportunityModal}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
                  title="Cerrar"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  value={opportunitySearch}
                  onChange={(event) => setOpportunitySearch(event.target.value)}
                  placeholder="Buscar empresa, requerimiento o tipo..."
                  className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => navigate("/seguimiento-licitaciones?accion=nueva&tipo=privado&continuar=cotizacion")}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus size={16} /> Registrar privada
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/seguimiento-licitaciones?accion=nueva&tipo=wherex&continuar=cotizacion")}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 text-sm font-semibold text-orange-700 hover:bg-orange-100"
                >
                  <Globe2 size={16} /> Registrar Wherex
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <label htmlFor="opportunity-status-filter" className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Estado
                </label>
                <select
                  id="opportunity-status-filter"
                  value={opportunityStatusFilter}
                  onChange={(event) => setOpportunityStatusFilter(event.target.value as typeof opportunityStatusFilter)}
                  className="h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="sin_atender">Sin atender</option>
                  <option value="en_atencion">En atención</option>
                  <option value="cotizacion_generada">Cotización generada</option>
                </select>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {loadingOpportunities ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 p-10 text-sm text-slate-500 dark:border-slate-800">
                  <Loader2 size={18} className="animate-spin text-blue-600" /> Cargando oportunidades...
                </div>
              ) : filteredOpportunityOptions.length > 0 ? (
                <div className="space-y-2">
                  {filteredOpportunityOptions.map((opportunity) => (
                    <button
                      key={opportunity.id}
                      type="button"
                      onClick={() => void startCotizacionFromOpportunity(opportunity)}
                      disabled={Boolean(assigningOpportunityId) || duplicatingFromOpportunity}
                      className="w-full rounded-2xl border border-slate-200 p-4 text-left transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60 dark:border-slate-800 dark:hover:bg-slate-900"
                    >
                      <div className="flex items-start gap-3">
                        <span className={`rounded-xl p-2 ${opportunity.tipo === "wherex" ? "bg-orange-100 text-orange-700" : "bg-emerald-100 text-emerald-700"}`}>
                          {opportunity.tipo === "wherex" ? <Globe2 size={18} /> : <Briefcase size={18} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-white">
                            {(assigningOpportunityId === opportunity.id || duplicatingFromOpportunity) && <Loader2 size={15} className="animate-spin text-blue-600" />}
                            <span className="truncate">{opportunity.empresa || "Sin empresa"}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {opportunity.tipo === "wherex" ? "Wherex" : opportunity.tipo === "licitacion" ? "Licitación" : "Privada"}
                            </span>
                          </span>
                          <span className="mt-1 block line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                            {opportunity.requerimiento || "Sin requerimiento"}
                          </span>
                          <span className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${opportunityStatusClass(opportunity.estado)}`}>
                            {opportunityStatusLabel(opportunity.estado)}
                          </span>
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">No hay oportunidades disponibles</p>
                  <p className="mt-1 text-sm text-slate-500">Solo se muestran oportunidades abiertas disponibles para tu usuario. Las privadas con cotización generada también permiten agregar otra.</p>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={closeOpportunityModal}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {cotizacionToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-slate-950">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 p-6 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-red-100 p-2 text-red-600">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Eliminar cotización
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Esta acción eliminará la cotización y sus datos asociados.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={Boolean(deletingCotizacionId)}
                className="rounded-lg p-2 text-slate-400 hover:bg-gray-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-900"
                title="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                <p className="font-semibold">{cotizacionToDelete.numero}</p>
                <p>{cotizacionToDelete.cliente_nombre || "Cliente no disponible"}</p>
                <p>{formatMoney(cotizacionToDelete.total, getSimboloMoneda(cotizacionToDelete))}</p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Escribe ELIMINAR para confirmar
                </label>
                <input
                  value={deleteConfirmationText}
                  onChange={(event) => setDeleteConfirmationText(event.target.value)}
                  disabled={Boolean(deletingCotizacionId)}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:bg-gray-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder="ELIMINAR"
                />
              </div>
            </div>

            <div className="flex gap-3 border-t border-gray-200 p-6 dark:border-slate-800">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={Boolean(deletingCotizacionId)}
                className="flex-1 rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-gray-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteCotizacion}
                disabled={deleteConfirmationText.trim().toUpperCase() !== "ELIMINAR" || Boolean(deletingCotizacionId)}
                className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingCotizacionId ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin" /> Eliminando...
                  </span>
                ) : (
                  "Eliminar definitivamente"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
