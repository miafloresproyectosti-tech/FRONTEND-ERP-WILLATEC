import { useState, useEffect } from "react";
import { useAuth } from "../AuthContext";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";

import {
  getClientes,
  createCliente,
  updateCliente,
  deleteCliente,
  type Cliente,
} from "../services/cliente.service";
import { ProcessHelpButton } from "../components/capacitacion/ProcessHelpButton";
import { useNotifications } from "../NotificationContext";
import { getPaginationItems } from "../utils/pagination";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import PageSizeSelect from "../components/ui/PageSizeSelect";
import { getMonedas, type Moneda } from "../services/moneda.service";
import {
  getTiposClientes,
  type TipoCliente,
} from "../services/tipoCliente.service";

// Formulario vacío tipado según la API
interface ClienteForm {
  nombre: string;
  ruc: string;
  correo: string;
  telefono: string;
  estado: "activo" | "inactivo";
  forma_pago: "AL CONTADO" | "CRÉDITO 15 DÍAS" | "CRÉDITO 30 DÍAS";
  tipo_cliente_id?: number;
  moneda_id?: number;
}

const FORM_VACIO: ClienteForm = {
  nombre: "",
  ruc: "",
  correo: "",
  telefono: "",
  estado: "activo",
  forma_pago: "CRÉDITO 30 DÍAS",
  tipo_cliente_id: undefined,
  moneda_id: undefined, // Se asignará la moneda predeterminada al abrir el modal
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Clientes() {
  const { addNotification, showToast } = useNotifications();
  const { hasPermission } = useAuth();
  const canCreateCliente = hasPermission("clientes.crear");
  const canEditCliente = hasPermission("clientes.editar");
  const canDeleteCliente = hasPermission("clientes.eliminar");

  const [clientesData, setClientesData] = useState<Cliente[]>([]);
  const [monedaOptions, setMonedaOptions] = useState<Moneda[]>([]);
  const [loadingMonedas, setLoadingMonedas] = useState(true);
  const [errorMonedas, setErrorMonedas] = useState("");

  const monedaPenId = monedaOptions.find(
    (moneda) => moneda.codigo === "PEN",
  )?.id;
  const [tipoClienteOptions, setTipoClienteOptions] = useState<TipoCliente[]>(
    [],
  );

  const [loadingTiposClientes, setLoadingTiposClientes] = useState(true);

  const [errorTiposClientes, setErrorTiposClientes] = useState("");

  const tipoProspectoId = tipoClienteOptions.find(
    (tipo) => tipo.nombre.trim().toLowerCase() === "prospecto",
  )?.id;
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalClientes, setTotalClientes] = useState(0);
  const paginationItems = getPaginationItems(currentPage, totalPages);
  const [perPage, setPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterEstado, setFilterEstado] = useState<
    "todos" | "activo" | "inactivo"
  >("todos");
  const [filterTipoCliente, setFilterTipoCliente] = useState("todos");
  const [filterFormaPago, setFilterFormaPago] = useState("todos");
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 350);

  const [clienteSeleccionado, setClienteSeleccionado] = useState<
    Partial<Cliente>
  >({
    nombre: "",
    ruc: "",
    correo: "",
    telefono: "",
    estado: "activo",
    tipo_cliente_id: undefined,
    moneda_id: undefined, // Se asignará la moneda predeterminada al abrir el modal
    forma_pago: "CRÉDITO 30 DÍAS",
  });

  const monedaValida = monedaOptions.some(
    (moneda) => moneda.id === Number(clienteSeleccionado.moneda_id),
  );

  const tipoClienteValido = tipoClienteOptions.some(
    (tipo) => tipo.id === Number(clienteSeleccionado.tipo_cliente_id),
  );

  const [clienteAEliminar, setClienteAEliminar] = useState<Cliente | null>(
    null,
  );
  const correoActual = String(clienteSeleccionado.correo || "").trim();
  const nombreActual = String(clienteSeleccionado.nombre || "").trim();

  // Filtrar clientes por búsqueda
  const currentItems = clientesData.filter((cliente) => {
    const matchesEstado =
      filterEstado === "todos" || cliente.estado === filterEstado;
    const tipoId = Number(
      cliente.tipo_cliente_id ??
        (cliente as any).tipoClienteId ??
        (cliente as any).tipo_cliente?.id,
    );
    const matchesTipo =
      filterTipoCliente === "todos" || tipoId === Number(filterTipoCliente);
    const matchesFormaPago =
      filterFormaPago === "todos" ||
      (cliente.forma_pago || "CRÉDITO 30 DÍAS") === filterFormaPago;

    return matchesEstado && matchesTipo && matchesFormaPago;
  });

  // Cargar catálogo de monedas desde el backend
  useEffect(() => {
    let cancelled = false;

    const fetchMonedas = async () => {
      try {
        setLoadingMonedas(true);
        setErrorMonedas("");

        const response = await getMonedas();

        if (cancelled) return;

        setMonedaOptions(response);

        if (response.length === 0) {
          setErrorMonedas("No hay monedas registradas.");
        }
      } catch (error) {
        if (cancelled) return;

        console.error("Error al cargar monedas:", error);
        setErrorMonedas("No se pudo cargar el catálogo de monedas.");
      } finally {
        if (!cancelled) {
          setLoadingMonedas(false);
        }
      }
    };

    fetchMonedas();

    return () => {
      cancelled = true;
    };
  }, []);

  // Cargar catálogo de tipos de clientes
  useEffect(() => {
    let cancelled = false;

    const fetchTiposClientes = async () => {
      try {
        setLoadingTiposClientes(true);
        setErrorTiposClientes("");

        const response = await getTiposClientes();

        if (cancelled) return;

        if (!Array.isArray(response) || response.length === 0) {
          setErrorTiposClientes("No hay tipos de clientes disponibles.");
          return;
        }

        setTipoClienteOptions(response);
      } catch (error) {
        if (cancelled) return;

        console.error("Error al cargar tipos de clientes:", error);

        setErrorTiposClientes(
          "No se pudo cargar el catálogo de tipos de clientes.",
        );
      } finally {
        if (!cancelled) {
          setLoadingTiposClientes(false);
        }
      }
    };

    fetchTiposClientes();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchClientes = async () => {
      try {
        setLoading(true);

        const response = await getClientes({
          page: currentPage,
          search: debouncedSearchTerm,
          perPage,
          estado: filterEstado === "todos" ? undefined : filterEstado,
          tipoClienteId:
            filterTipoCliente === "todos"
              ? undefined
              : Number(filterTipoCliente),
          formaPago: filterFormaPago === "todos" ? undefined : filterFormaPago,
        });

        if (cancelled) return;
        setClientesData(response.data);
        setTotalPages(response.last_page);
        setTotalClientes(response.total);
      } catch (error) {
        console.error(error);
        addNotification({
          title: "Error al cargar clientes",
          description: "No se pudo obtener la lista de clientes.",
          type: "warning",
          icon: "MessageCircle",
          route: "/clientes",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchClientes();
    return () => {
      cancelled = true;
    };
  }, [
    currentPage,
    debouncedSearchTerm,
    filterEstado,
    filterTipoCliente,
    filterFormaPago,
    perPage,
  ]);

  const handleNuevo = () => {
    if (!canCreateCliente) return;

    setClienteSeleccionado({
      ...FORM_VACIO,
      tipo_cliente_id: tipoProspectoId,
      moneda_id: monedaPenId,
    });

    setModoEdicion(false);
    setOpenModal(true);
  };

  const handleEditar = (cliente: Cliente) => {
    if (!canEditCliente) return;
    setClienteSeleccionado(cliente);
    setModoEdicion(true);
    setOpenModal(true);
  };

  const confirmarEliminar = async () => {
    if (!canDeleteCliente || !clienteAEliminar) return;

    try {
      setSaving(true);
      await deleteCliente(clienteAEliminar.id);
      setClientesData((prev) =>
        prev.filter((c) => c.id !== clienteAEliminar.id),
      );
      addNotification({
        title: "Cliente eliminado",
        description: `Cliente ${clienteAEliminar.nombre} eliminado correctamente.`,
        type: "success",
        icon: "CheckCircle",
        route: "/clientes",
      });
    } catch (error) {
      console.error(error);
      addNotification({
        title: "Error al eliminar cliente",
        description: "No se pudo eliminar el cliente. Intenta de nuevo.",
        type: "warning",
        icon: "MessageCircle",
        route: "/clientes",
      });
    } finally {
      setSaving(false);
      setClienteAEliminar(null);
    }
  };

  const getClientSaveErrorText = (error: any): string => {
    const data = error?.response?.data;
    const validationMessages =
      data?.errors && typeof data.errors === "object"
        ? Object.values(data.errors).flat().filter(Boolean).join(" ")
        : "";

    return [
      typeof data === "string" ? data : "",
      data?.message,
      validationMessages,
      error?.message,
    ]
      .filter(
        (value): value is string =>
          typeof value === "string" && value.trim().length > 0,
      )
      .join(" ")
      .toLowerCase();
  };

  const isDuplicateClientError = (error: any): boolean => {
    const status = Number(error?.response?.status);
    const text = getClientSaveErrorText(error);

    return (
      status === 409 ||
      /duplicate|duplicad|already exists|unique constraint|integrity constraint|ya existe|ya esta registrado|ya está registrado/.test(
        text,
      ) ||
      (status === 422 &&
        /(nombre|ruc|dni|cliente)/.test(text) &&
        /(unique|taken|existe|registr|duplic)/.test(text))
    );
  };

  const getExistingClientName = (error: any, fallback: string): string => {
    const data = error?.response?.data;
    const possibleNames = [
      data?.cliente?.nombre,
      data?.cliente_existente?.nombre,
      data?.existing_client?.nombre,
      data?.data?.cliente?.nombre,
      data?.nombre,
    ];

    return (
      possibleNames
        .find((value) => typeof value === "string" && value.trim())
        ?.trim() || fallback
    );
  };

  const handleGuardar = async () => {
    if (modoEdicion && !canEditCliente) return;
    if (!modoEdicion && !canCreateCliente) return;
    const nombre = String(clienteSeleccionado.nombre || "").trim();
    const correo = String(clienteSeleccionado.correo || "").trim();
    const telefono = String(clienteSeleccionado.telefono || "").trim();

    if (!nombre) return;

    if (loadingMonedas || errorMonedas || !monedaValida) {
      showToast({
        title: "Moneda inválida",
        description: "Selecciona una moneda válida antes de continuar.",
        type: "warning",
      });

      return;
    }

    if (loadingTiposClientes || errorTiposClientes || !tipoClienteValido) {
      showToast({
        title: "Tipo de cliente inválido",
        description: "Selecciona un tipo de cliente válido.",
        type: "warning",
      });

      return;
    }

    if (correo && !EMAIL_REGEX.test(correo)) {
      addNotification({
        title: "Correo inválido",
        description:
          "Ingresa un correo válido, por ejemplo cliente@empresa.com.",
        type: "warning",
        icon: "MessageCircle",
        route: "/clientes",
      });
      return;
    }

    const payload = {
      nombre,
      ruc: String(clienteSeleccionado.ruc || "").trim(),
      correo: correo || null,
      telefono: telefono || null,
      estado: clienteSeleccionado.estado || "activo",
      tipo_cliente_id: Number(clienteSeleccionado.tipo_cliente_id),
      moneda_id: Number(clienteSeleccionado.moneda_id),
      forma_pago: clienteSeleccionado.forma_pago || "CRÉDITO 30 DÍAS",
    };

    try {
      setSaving(true);

      if (modoEdicion && clienteSeleccionado.id) {
        const updated = await updateCliente(clienteSeleccionado.id, payload);
        setClientesData((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
        addNotification({
          title: "Cliente actualizado",
          description: `El cliente ${updated.nombre} se actualizó correctamente.`,
          type: "success",
          icon: "CheckCircle",
          route: "/clientes",
        });
      } else {
        const created = await createCliente(payload);
        setClientesData((prev) => [created, ...prev]);
        addNotification({
          title: "Cliente creado",
          description: `El cliente ${created.nombre} se creó correctamente.`,
          type: "success",
          icon: "CheckCircle",
          route: "/clientes",
        });
      }

      setOpenModal(false);
    } catch (error: any) {
      console.error(error);

      if (!modoEdicion && isDuplicateClientError(error)) {
        const existingName = getExistingClientName(error, nombre);
        showToast({
          title: "Cliente ya registrado",
          description: `El cliente "${existingName}" ya está registrado. Búscalo en la lista de clientes o revisa sus datos.`,
          type: "warning",
        });
        return;
      }

      addNotification({
        title: modoEdicion
          ? "Error al actualizar cliente"
          : "Error al crear cliente",
        description:
          error?.response?.data?.message ||
          "Hubo un problema al guardar los datos. Intenta nuevamente.",
        type: "warning",
        icon: "MessageCircle",
        route: "/clientes",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleEstadoFilterChange = (value: "todos" | "activo" | "inactivo") => {
    setFilterEstado(value);
    setCurrentPage(1);
  };

  const handleTipoClienteFilterChange = (value: string) => {
    setFilterTipoCliente(value);
    setCurrentPage(1);
  };

  const handleFormaPagoFilterChange = (value: string) => {
    setFilterFormaPago(value);
    setCurrentPage(1);
  };

  const handleInputChange = (
    field: keyof Partial<Cliente>,
    value: string | number,
  ) => {
    setClienteSeleccionado((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const getTipoClienteLabel = (cliente: Cliente) => {
    const tipoId = Number(
      cliente.tipo_cliente_id ??
        (cliente as any).tipoClienteId ??
        (cliente as any).tipo_cliente?.id,
    );

    return (
      (cliente as any).tipo_cliente?.nombre ||
      tipoClienteOptions.find((tipo) => tipo.id === tipoId)?.nombre ||
      "-"
    );
  };

  const getMonedaLabel = (cliente: Cliente) => {
    const monedaId = Number(
      cliente.moneda_id ??
        (cliente as any).monedaId ??
        (cliente as any).moneda?.id,
    );

    return (
      (cliente as any).moneda?.codigo ||
      monedaOptions.find((moneda) => moneda.id === monedaId)?.codigo ||
      "-"
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-700">
            Gestion comercial
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
            Clientes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Gestión de clientes del sistema ({totalClientes} total)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProcessHelpButton processKey="clientes.consultar" />
          {canCreateCliente && (
            <button
              onClick={handleNuevo}
              disabled={loadingMonedas || loadingTiposClientes}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white shadow-sm transition hover:bg-blue-800 sm:w-auto sm:gap-2 sm:px-4"
              title="Nuevo Cliente"
            >
              <Plus size={20} />
              <span className="hidden sm:inline">Nuevo Cliente</span>
            </button>
          )}
        </div>
      </div>

      {/* Buscador */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_200px_220px] xl:items-end">
          <div className="w-full md:col-span-2 xl:col-span-1">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
              Buscar
            </label>
            <div className="flex h-10 items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
              <Search size={18} className="text-gray-500 flex-shrink-0" />
              <input
                type="text"
                placeholder="Buscar cliente por nombre, email o teléfono..."
                value={searchTerm}
                onChange={handleSearch}
                className="w-full bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400"
              />
            </div>
          </div>

          <>
            <select
              value={filterEstado}
              onChange={(event) =>
                handleEstadoFilterChange(
                  event.target.value as "todos" | "activo" | "inactivo",
                )
              }
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-gray-700 outline-none transition hover:border-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
            >
              <option value="todos">Todos los estados</option>
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo</option>
            </select>

            <select
              value={filterTipoCliente}
              disabled={loadingTiposClientes || !!errorTiposClientes}
              onChange={(event) =>
                handleTipoClienteFilterChange(event.target.value)
              }
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-gray-700 outline-none transition hover:border-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
            >
              <option value="todos">Todos los tipos</option>
              {tipoClienteOptions.map((tipo) => (
                <option key={tipo.id} value={tipo.id}>
                  {tipo.nombre}
                </option>
              ))}
            </select>

            <select
              value={filterFormaPago}
              onChange={(event) =>
                handleFormaPagoFilterChange(event.target.value)
              }
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-gray-700 outline-none transition hover:border-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
            >
              <option value="todos">Todas las formas de pago</option>
              <option value="AL CONTADO">Al contado</option>
              <option value="CRÉDITO 15 DÍAS">Crédito 15 días</option>
              <option value="CRÉDITO 30 DÍAS">Crédito 30 días</option>
            </select>
          </>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 px-6 py-12 text-gray-500 lg:hidden">
            <Loader2 className="animate-spin" size={18} />
            Cargando clientes...
          </div>
        ) : currentItems.length > 0 ? (
          <div className="grid gap-3 p-4 lg:hidden">
            {currentItems.map((cliente) => (
              <div
                key={cliente.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-gray-900">
                      {cliente.nombre}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      RUC o DNI {cliente.ruc || "-"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      cliente.estado === "activo"
                        ? "border-green-200 bg-green-100 text-green-700"
                        : "border-red-200 bg-red-100 text-red-700"
                    }`}
                  >
                    {cliente.estado}
                  </span>
                </div>

                <div className="mt-4 grid gap-2 text-sm text-gray-600">
                  <div className="flex min-w-0 items-center gap-2">
                    <Mail size={15} className="shrink-0 text-gray-400" />
                    <span className="truncate">{cliente.correo || "-"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone size={15} className="shrink-0 text-gray-400" />
                    <span>{cliente.telefono || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                    <div>
                      <p className="font-semibold uppercase text-gray-400">
                        Tipo
                      </p>
                      <p className="mt-1 font-medium text-gray-700">
                        {getTipoClienteLabel(cliente)}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase text-gray-400">
                        Moneda
                      </p>
                      <p className="mt-1 font-medium text-gray-700">
                        {getMonedaLabel(cliente)}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase text-gray-400">
                        Forma de pago
                      </p>
                      <p className="mt-1 font-medium text-blue-700">
                        {cliente.forma_pago || "CRÉDITO 30 DÍAS"}
                      </p>
                    </div>
                  </div>
                </div>

                {(canEditCliente || canDeleteCliente) && (
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-gray-100 pt-3">
                    {canEditCliente && (
                      <button
                        onClick={() => handleEditar(cliente)}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-100 text-sm font-semibold text-blue-700 hover:bg-blue-200"
                      >
                        <Pencil size={16} />
                        Editar
                      </button>
                    )}

                    {canDeleteCliente && (
                      <button
                        onClick={() => setClienteAEliminar(cliente)}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-red-100 text-sm font-semibold text-red-700 hover:bg-red-200"
                      >
                        <Trash2 size={16} />
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="px-6 py-12 text-center text-gray-500 lg:hidden">
            {searchTerm ||
            filterEstado !== "todos" ||
            filterTipoCliente !== "todos" ||
            filterFormaPago !== "todos"
              ? "No se encontraron clientes"
              : "No hay clientes"}
          </div>
        )}

        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[1060px] table-fixed">
            <colgroup>
              <col className="w-[16%]" />
              <col className="w-[10%]" />
              <col className="w-[18%]" />
              <col className="w-[10%]" />
              <col className="w-[9%]" />
              <col className="w-[11%]" />
              <col className="w-[9%]" />
              <col className="w-[14%]" />
              <col className="w-[118px]" />
            </colgroup>
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Empresa
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  RUC / DNI
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Correo
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Teléfono
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Estado
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Tipo cliente
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Moneda
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                  Forma de pago
                </th>
                <th className="sticky right-0 z-10 bg-gray-50 text-center px-4 py-4 text-sm font-semibold text-gray-600 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-12 text-center text-gray-500"
                  >
                    <div className="flex items-center justify-center gap-3">
                      <Loader2 className="animate-spin" size={18} />
                      Cargando clientes...
                    </div>
                  </td>
                </tr>
              ) : currentItems.length > 0 ? (
                currentItems.map((cliente) => (
                  <tr
                    key={cliente.id}
                    className="border-b border-slate-100 transition hover:bg-blue-50/40"
                  >
                    <td className="px-6 py-5">
                      <div>
                        <h3
                          className="truncate font-semibold text-gray-800"
                          title={cliente.nombre}
                        >
                          {cliente.nombre}
                        </h3>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="text-gray-600">{cliente.ruc}</div>
                    </td>

                    <td className="px-6 py-5">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail size={16} />
                        <span className="truncate max-w-[200px]">
                          {cliente.correo || "-"}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-5">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Phone size={16} />
                        {cliente.telefono || "-"}
                      </div>
                    </td>

                    <td className="px-6 py-5">
                      <span
                        className={`
                        px-3 py-1 rounded-full text-xs font-medium
                        ${
                          cliente.estado === "activo"
                            ? "bg-green-100 text-green-700 border border-green-200"
                            : "bg-red-100 text-red-700 border border-red-200"
                        }
                      `}
                      >
                        {cliente.estado}
                      </span>
                    </td>

                    <td className="px-6 py-5 text-gray-600">
                      <span
                        className="block truncate"
                        title={getTipoClienteLabel(cliente)}
                      >
                        {getTipoClienteLabel(cliente)}
                      </span>
                    </td>

                    <td className="px-4 py-5 text-gray-600">
                      <span
                        className="block truncate"
                        title={getMonedaLabel(cliente)}
                      >
                        {getMonedaLabel(cliente)}
                      </span>
                    </td>

                    <td className="px-4 py-5">
                      <span
                        className="inline-flex max-w-full rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                        title={cliente.forma_pago || "CRÉDITO 30 DÍAS"}
                      >
                        <span className="truncate">
                          {cliente.forma_pago || "CRÉDITO 30 DÍAS"}
                        </span>
                      </span>
                    </td>

                    <td className="sticky right-0 bg-white px-4 py-5 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                      <div className="flex items-center justify-center gap-2">
                        {canEditCliente && (
                          <button
                            onClick={() => handleEditar(cliente)}
                            className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center hover:bg-blue-200 transition-all duration-200 hover:scale-105 shadow-sm"
                            title="Editar"
                          >
                            <Pencil size={18} />
                          </button>
                        )}
                        {canDeleteCliente && (
                          <button
                            onClick={() => setClienteAEliminar(cliente)}
                            className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center hover:bg-red-200 transition-all duration-200 hover:scale-105 shadow-sm"
                            title="Eliminar"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}

                        {!canEditCliente && !canDeleteCliente && (
                          <span className="text-gray-400 text-sm">
                            Sin acciones
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-12 text-center text-gray-500"
                  >
                    {searchTerm ||
                    filterEstado !== "todos" ||
                    filterTipoCliente !== "todos" ||
                    filterFormaPago !== "todos"
                      ? "No se encontraron clientes"
                      : "No hay clientes"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINACION */}
        {totalClientes > 0 && (
          <div className="border-t border-slate-200 bg-slate-50/60 px-6 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2 text-sm text-gray-600 sm:flex-row sm:items-center sm:gap-4">
                <span>
                  Mostrando página {currentPage} de {totalPages} —{" "}
                  {totalClientes} clientes
                </span>
                <PageSizeSelect
                  value={perPage}
                  onChange={(value) => {
                    setPerPage(value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(prev - 1, 1))
                    }
                    disabled={currentPage === 1}
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  {paginationItems.map((item) =>
                    typeof item === "number" ? (
                      <button
                        key={item}
                        onClick={() => setCurrentPage(item)}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 font-medium ${
                          currentPage === item
                            ? "bg-blue-600 text-white shadow-md hover:shadow-lg"
                            : "text-gray-600 hover:bg-gray-200 hover:shadow-sm"
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        className="w-10 h-10 flex items-center justify-center text-gray-400 select-none"
                      >
                        ...
                      </span>
                    ),
                  )}

                  <button
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                    }
                    disabled={currentPage === totalPages}
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODAL CONFIRMAR ELIMINAR */}
      {clienteAEliminar && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl border border-gray-200">
            <div className="text-center mb-6">
              <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <Trash2 size={32} className="text-red-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">
                ¿Eliminar cliente?
              </h3>
              <p className="text-gray-600">
                ¿Estás seguro de que deseas eliminar{" "}
                <strong>"{clienteAEliminar.nombre}"</strong>?
              </p>
            </div>
            <div className="flex gap-3 pt-6 border-t border-gray-200">
              <button
                onClick={() => setClienteAEliminar(null)}
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 px-6 rounded-2xl transition-all duration-200 font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarEliminar}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-3 px-6 rounded-2xl transition-all duration-200 font-medium shadow-sm hover:shadow-md"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear/Editar */}
      {openModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-white to-gray-50 w-full max-w-2xl rounded-3xl p-8 shadow-2xl border border-white/50 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-8 pb-6 border-b border-gray-200">
              <div className="space-y-1">
                <h2 className="text-3xl font-bold bg-gradient-to-r from-gray-800 to-gray-600 bg-clip-text text-transparent">
                  {modoEdicion ? "Editar Cliente" : "Nuevo Cliente"}
                </h2>
                <p className="text-gray-500 text-sm">
                  Completa la información del cliente
                </p>
              </div>

              <button
                onClick={() => setOpenModal(false)}
                className="w-12 h-12 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-sm"
              >
                <X size={20} className="text-gray-600" />
              </button>
            </div>

            {/* Formulario */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* NOMBRE EMPRESA */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    Nombre de la empresa
                  </label>
                  <input
                    type="text"
                    value={clienteSeleccionado.nombre || ""}
                    onChange={(e) =>
                      handleInputChange("nombre", e.target.value)
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="Ej: Tech Solutions SAC"
                  />
                </div>

                {/* FORMA DE PAGO */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Forma de pago predeterminada
                  </label>
                  <select
                    value={clienteSeleccionado.forma_pago || "CRÉDITO 30 DÍAS"}
                    onChange={(e) =>
                      handleInputChange("forma_pago", e.target.value)
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-blue-100 bg-blue-50/40 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 transition-all duration-200 shadow-sm hover:shadow-md"
                  >
                    <option value="AL CONTADO">AL CONTADO</option>
                    <option value="CRÉDITO 15 DÍAS">CRÉDITO 15 DÍAS</option>
                    <option value="CRÉDITO 30 DÍAS">CRÉDITO 30 DÍAS</option>
                  </select>
                  <p className="text-xs text-gray-500">
                    Se aplicará automáticamente al crear una cotización.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* RUC O DNI */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    RUC o DNI
                  </label>
                  <input
                    type="text"
                    value={clienteSeleccionado.ruc || ""}
                    onChange={(e) => handleInputChange("ruc", e.target.value)}
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="RUC: 20123456789 / DNI: 12345678"
                  />
                </div>

                {/* EMAIL */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <Mail size={16} className="text-blue-500" />
                    Email
                  </label>
                  <input
                    type="email"
                    value={clienteSeleccionado.correo || ""}
                    onChange={(e) =>
                      handleInputChange("correo", e.target.value)
                    }
                    onBlur={() => handleInputChange("correo", correoActual)}
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="cliente@empresa.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* TELEFONO */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <Phone size={16} className="text-blue-500" />
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    value={clienteSeleccionado.telefono || ""}
                    onChange={(e) =>
                      handleInputChange("telefono", e.target.value)
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="987654321"
                  />
                </div>

                {/* ESTADO */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Estado
                  </label>
                  <div className="flex gap-4 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <input
                        type="radio"
                        name="estado"
                        value="activo"
                        checked={clienteSeleccionado.estado === "activo"}
                        onChange={() => handleInputChange("estado", "activo")}
                        className="w-5 h-5 text-blue-600 bg-gray-100 border-gray-300 focus:ring-blue-500 rounded-full"
                      />
                      <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                        Activo
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <input
                        type="radio"
                        name="estado"
                        value="inactivo"
                        checked={clienteSeleccionado.estado === "inactivo"}
                        onChange={() => handleInputChange("estado", "inactivo")}
                        className="w-5 h-5 text-blue-600 bg-gray-100 border-gray-300 focus:ring-blue-500 rounded-full"
                      />
                      <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                        Inactivo
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Tipo de cliente
                  </label>

                  <select
                    value={
                      tipoClienteValido
                        ? clienteSeleccionado.tipo_cliente_id
                        : ""
                    }
                    onChange={(e) =>
                      handleInputChange(
                        "tipo_cliente_id",
                        Number(e.target.value),
                      )
                    }
                    disabled={loadingTiposClientes || !!errorTiposClientes}
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 transition-all duration-200 shadow-sm hover:shadow-md disabled:opacity-50"
                  >
                    <option value="" disabled>
                      {loadingTiposClientes
                        ? "Cargando tipos de clientes..."
                        : "Seleccionar tipo de cliente"}
                    </option>

                    {tipoClienteOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.nombre}
                      </option>
                    ))}
                  </select>

                  {errorTiposClientes && (
                    <p className="text-xs text-red-600">{errorTiposClientes}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Moneda
                  </label>

                  <select
                    value={monedaValida ? clienteSeleccionado.moneda_id : ""}
                    onChange={(e) =>
                      handleInputChange("moneda_id", Number(e.target.value))
                    }
                    disabled={loadingMonedas || !!errorMonedas}
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 transition-all duration-200 shadow-sm hover:shadow-md disabled:opacity-50"
                  >
                    <option value="" disabled>
                      {loadingMonedas
                        ? "Cargando monedas..."
                        : "Seleccionar moneda"}
                    </option>

                    {monedaOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.codigo}
                      </option>
                    ))}
                  </select>

                  {errorMonedas && (
                    <p className="text-xs text-red-600">{errorMonedas}</p>
                  )}
                </div>
              </div>

              {/* Botones */}
              <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-gray-200">
                <button
                  onClick={() => setOpenModal(false)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-4 px-6 rounded-2xl transition-all duration-200 font-semibold shadow-sm hover:shadow-md"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleGuardar}
                  disabled={
                    !nombreActual ||
                    saving ||
                    loadingMonedas ||
                    !!errorMonedas ||
                    !monedaValida ||
                    loadingTiposClientes ||
                    !!errorTiposClientes ||
                    !tipoClienteValido
                  }
                  className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white py-4 px-6 rounded-2xl transition-all duration-200 font-semibold shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-sm"
                >
                  {modoEdicion ? "Actualizar Cliente" : "Crear Cliente"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
