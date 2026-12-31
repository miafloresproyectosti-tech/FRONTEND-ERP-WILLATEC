import DetalleAbastecimiento from "../components/compras/DetalleAbastecimiento";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";

import { useAuth } from "../AuthContext";
import {
  hasAnyExactPermission,
  purchaseOperationRoles,
} from "../utils/permissions";
import {
  cancelarCompra,
  confirmarCompra,
  getCompra,
  getCompras,
  type Compra,
  type CompraItem,
} from "../services/compra.service";
import RecepcionModal from "../components/compras/RecepcionModal";
import AlertasOperativasSummary from "../components/contabilidad/AlertasOperativasSummary";

const perPageOptions = [5, 10, 25, 50, 100];

const estadoOptions = [
  { value: "todos", label: "Todos" },
  { value: "borrador", label: "Borrador" },
  { value: "confirmada", label: "Confirmada" },
  { value: "parcialmente_recibida", label: "Parcialmente recibida" },
  { value: "recibida", label: "Recibida" },
  { value: "cancelada", label: "Cancelada" },
];

const modalidadOptions = [
  { value: "todos", label: "Todas" },
  { value: "directa", label: "Compra directa" },
  { value: "oc_proveedor", label: "OC proveedor" },
];

const estadoClasses: Record<string, string> = {
  borrador: "border-slate-200 bg-slate-50 text-slate-700",
  confirmada: "border-blue-200 bg-blue-50 text-blue-700",
  parcialmente_recibida: "border-amber-200 bg-amber-50 text-amber-700",
  recibida: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelada: "border-red-200 bg-red-50 text-red-700",
};

const labelize = (value?: string | null) =>
  (value || "-")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const numberValue = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatDate = (value?: string | null) =>
  value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
        "es-PE",
        {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        },
      )
    : "-";

const getSymbol = (compra?: Compra | null) =>
  compra?.moneda?.simbolo || compra?.moneda?.codigo || "";

const formatMoney = (value: unknown, compra?: Compra | null) =>
  `${getSymbol(compra)} ${numberValue(value).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const itemSubtotal = (item: CompraItem) =>
  numberValue(item.cantidad) * numberValue(item.costo_unitario_estimado);

const hasPendingReception = (compra: Compra) =>
  (compra.items || []).some(
    (item) =>
      item.estado !== "cancelado" &&
      numberValue(item.cantidad) - numberValue(item.cantidad_recibida) > 0,
  );

export default function Compras() {
  const requestId = useRef(0);
  const { user } = useAuth();
  const navigate = useNavigate();
  const canWrite = purchaseOperationRoles.includes(user?.role ?? "");
  const puedeVerFinanzas = hasAnyExactPermission(
    user,
    "contabilidad",
    "contabilidad.comprobantes",
  );

  const [rows, setRows] = useState<Compra[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [estado, setEstado] = useState("todos");
  const [modalidad, setModalidad] = useState("todos");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedDetail, setSelectedDetail] = useState<Compra | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<number | null>(null);
  const [receptionLoadingId, setReceptionLoadingId] = useState<number | null>(
    null,
  );
  const [receiveModal, setReceiveModal] = useState<Compra | null>(null);

  const [pendingAction, setPendingAction] = useState<{
    compra: Compra;
    action: "confirmar" | "cancelar";
  } | null>(null);

  const fetchRows = async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await getCompras({
        page,
        perPage,
        buscar: search,
        estado,
        modalidad,
      });
      if (currentRequest !== requestId.current) return;
      setRows(response.data);
      setLastPage(response.last_page);
      setTotal(response.total);
    } catch (err: any) {
      if (currentRequest !== requestId.current) return;
      setError(
        err?.response?.data?.message || "No se pudieron cargar las compras.",
      );
      setRows([]);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(fetchRows, 250);
    return () => window.clearTimeout(timer);
  }, [estado, modalidad, page, perPage, search]);

  const openDetail = async (compra: Compra) => {
    setDetailLoadingId(compra.id);
    try {
      const detail = await getCompra(compra.id);
      setSelectedDetail(detail);
    } catch (err: any) {
      setError(err?.response?.data?.message || "No se pudo cargar el detalle.");
    } finally {
      setDetailLoadingId(null);
    }
  };

  const runAction = async (
    compra: Compra,
    action: "confirmar" | "cancelar",
  ) => {
    setPendingAction({ compra, action });
  };

  const executeAction = async () => {
    if (!pendingAction) return;
    const { compra, action } = pendingAction;
    setActionLoading(`${action}-${compra.id}`);
    setError("");
    try {
      const updated =
        action === "confirmar"
          ? await confirmarCompra(compra.id)
          : await cancelarCompra(compra.id);
      setRows((current) =>
        current.map((row) =>
          row.id === updated.id ? { ...row, ...updated } : row,
        ),
      );
      if (selectedDetail?.id === updated.id)
        setSelectedDetail(await getCompra(updated.id));
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          Object.values(err?.response?.data?.errors || {})
            ?.flat()?.[0]
            ?.toString() ||
          "No se pudo completar la accion.",
      );
    } finally {
      setActionLoading(null);
      setPendingAction(null);
    }
  };

  const openReceiveModal = async (compra: Compra) => {
    setReceptionLoadingId(compra.id);
    setError("");
    try {
      const detail = await getCompra(compra.id);
      if (!hasPendingReception(detail)) return;
      setReceiveModal(detail);
    } catch (err: any) {
      setError(
        err?.response?.data?.message || "No se pudo cargar la recepcion.",
      );
    } finally {
      setReceptionLoadingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-3 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">
              Compras
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              Bandeja de compras
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Controla compras en borrador, confirmadas y pendientes de
              recepcion.
            </p>
          </div>

          <p className="text-sm font-semibold text-slate-500">
            Las compras se generan desde los requerimientos.
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <strong>COMPRA CONFIRMADA:</strong> pendiente de recepcion. No
          significa producto recibido ni stock actualizado.
        </div>

        <AlertasOperativasSummary
          codes={[
            "compra_sin_comprobante",
            "recepcion_sin_factura_proveedor",
            "compra_confirmada_sin_recepcion",
          ]}
        />

        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_180px_180px_120px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por numero o proveedor"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <select
            value={estado}
            onChange={(event) => {
              setEstado(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
          >
            {estadoOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={modalidad}
            onChange={(event) => {
              setModalidad(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
          >
            {modalidadOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={fetchRows}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refrescar
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-[980px] w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Numero</th>
                  <th className="px-4 py-3">Proveedor</th>
                  <th className="px-4 py-3">Trazabilidad</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Modalidad</th>
                  <th className="px-4 py-3">Estado</th>
                  {puedeVerFinanzas && <th className="px-4 py-3">Moneda</th>}
                  {puedeVerFinanzas && (
                    <th className="px-4 py-3 text-right">Total estimado</th>
                  )}
                  <th className="px-4 py-3 text-center">Items</th>
                  <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && (
                  <tr>
                    <td
                      colSpan={puedeVerFinanzas ? 10 : 8}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
                      Cargando compras...
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((compra) => (
                    <tr key={compra.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {compra.numero}
                      </td>
                      <td className="px-4 py-3">
                        {compra.proveedor?.nombre || "-"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {compra.oc_emitida?.numero && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/ordenes-compra/emitidas/${compra.oc_emitida?.id}`,
                              )
                            }
                            className="block text-left hover:text-blue-700 hover:underline"
                          >
                            OC proveedor:{" "}
                            <strong>{compra.oc_emitida.numero}</strong>
                          </button>
                        )}
                        {compra.items?.some(
                          (item) =>
                            item.requerimiento_compra_item?.requerimiento,
                        ) ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/compras/requerimientos?requerimiento_id=${compra.items?.find((item) => item.requerimiento_compra_item?.requerimiento)?.requerimiento_compra_item?.requerimiento?.id}`,
                              )
                            }
                            className="block text-left hover:text-blue-700 hover:underline"
                          >
                            Req.{" "}
                            {compra.items?.find(
                              (item) =>
                                item.requerimiento_compra_item?.requerimiento,
                            )?.requerimiento_compra_item?.requerimiento
                              ?.numero || "-"}
                          </button>
                        ) : null}
                        {compra.items?.find(
                          (item) =>
                            item.requerimiento_compra_item?.requerimiento
                              ?.oc_recibida,
                        )?.requerimiento_compra_item?.requerimiento?.oc_recibida
                          ?.cotizacion_id && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/cotizaciones/${compra.items?.find((item) => item.requerimiento_compra_item?.requerimiento?.oc_recibida)?.requerimiento_compra_item?.requerimiento?.oc_recibida?.cotizacion_id}/view`,
                              )
                            }
                            className="block text-left text-blue-700 hover:underline"
                          >
                            Cotización{" "}
                            {compra.items?.find(
                              (item) =>
                                item.requerimiento_compra_item?.requerimiento
                                  ?.oc_recibida,
                            )?.requerimiento_compra_item?.requerimiento
                              ?.oc_recibida?.cotizacion?.numero ||
                              `#${compra.items?.find((item) => item.requerimiento_compra_item?.requerimiento?.oc_recibida)?.requerimiento_compra_item?.requerimiento?.oc_recibida?.cotizacion_id}`}
                          </button>
                        )}
                        {!compra.oc_emitida?.numero &&
                          !compra.items?.some(
                            (item) =>
                              item.requerimiento_compra_item?.requerimiento,
                          ) &&
                          "Compra directa"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(compra.fecha_compra)}
                      </td>
                      <td className="px-4 py-3">
                        {labelize(compra.modalidad)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-1 text-xs font-semibold ${estadoClasses[compra.estado] || estadoClasses.borrador}`}
                        >
                          {labelize(compra.estado)}
                        </span>
                        {compra.estado === "confirmada" && (
                          <span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">
                            Pendiente recepcion
                          </span>
                        )}
                      </td>
                      {puedeVerFinanzas && (
                        <td className="px-4 py-3">
                          {compra.moneda?.codigo || "—"}
                        </td>
                      )}
                      {puedeVerFinanzas && (
                        <td className="px-4 py-3 text-right font-semibold">
                          {formatMoney(compra.total_estimado, compra)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-center">
                        {compra.items_count || compra.items?.length || 0}
                      </td>
                      <td className="sticky right-0 bg-white px-4 py-3 text-right shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openDetail(compra)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                            title="Ver detalle"
                          >
                            {detailLoadingId === compra.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye size={16} />
                            )}
                          </button>
                          {canWrite && compra.estado === "borrador" && (
                            <button
                              type="button"
                              onClick={() => runAction(compra, "confirmar")}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100"
                              title="Confirmar compra"
                            >
                              {actionLoading === `confirmar-${compra.id}` ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 size={16} />
                              )}
                            </button>
                          )}
                          {canWrite &&
                            ["confirmada", "parcialmente_recibida"].includes(
                              compra.estado,
                            ) &&
                            hasPendingReception(compra) && (
                              <button
                                type="button"
                                disabled={receptionLoadingId !== null}
                                onClick={() => openReceiveModal(compra)}
                                className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-700 hover:bg-amber-100"
                                title="Recepcionar productos y series"
                              >
                                {receptionLoadingId === compra.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <ShoppingBag size={16} />
                                )}
                              </button>
                            )}
                          {canWrite &&
                            ![
                              "cancelada",
                              "recibida",
                              "parcialmente_recibida",
                            ].includes(compra.estado) && (
                              <button
                                type="button"
                                onClick={() => runAction(compra, "cancelar")}
                                className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                                title="Cancelar compra"
                              >
                                {actionLoading === `cancelar-${compra.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Ban size={16} />
                                )}
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={puedeVerFinanzas ? 10 : 8}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      No se encontraron compras.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Total: <strong>{total}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={perPage}
              onChange={(event) => {
                setPerPage(Number(event.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 px-2 py-1.5"
            >
              {perPageOptions.map((option) => (
                <option key={option} value={option}>
                  {option} por pagina
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Anterior
            </button>
            <span>
              Pagina {page} de {lastPage}
            </span>
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(lastPage, current + 1))
              }
              disabled={page >= lastPage}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {receiveModal && (
        <RecepcionModal
          origen={{ compra: receiveModal }}
          onClose={() => setReceiveModal(null)}
          onConfirmed={() => {
            setReceiveModal(null);
            void fetchRows();
            if (selectedDetail?.id === receiveModal.id)
              void openDetail(receiveModal);
          }}
        />
      )}

      {pendingAction && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">
              {pendingAction.action === "confirmar"
                ? "Confirmar compra"
                : "Cancelar compra"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {pendingAction.action === "confirmar"
                ? `La compra ${pendingAction.compra.numero} quedará pendiente de recepción. El stock todavía no cambiará.`
                : `¿Deseas cancelar la compra ${pendingAction.compra.numero}? Esta acción no ingresará productos al stock.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={Boolean(actionLoading)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-slate-700 disabled:opacity-50"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={executeAction}
                disabled={Boolean(actionLoading)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold text-white disabled:opacity-50 ${pendingAction.action === "confirmar" ? "bg-blue-700" : "bg-red-600"}`}
              >
                {actionLoading && (
                  <Loader2 size={17} className="animate-spin" />
                )}
                {actionLoading
                  ? "Procesando..."
                  : pendingAction.action === "confirmar"
                    ? "Confirmar compra"
                    : "Cancelar compra"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedDetail && !pendingAction && (
        <DetalleAbastecimiento
          tipo="compra"
          numero={selectedDetail.numero}
          estado={labelize(selectedDetail.estado)}
          color={estadoClasses[selectedDetail.estado] || estadoClasses.borrador}
          subtitulo={
            selectedDetail.proveedor?.nombre || "Proveedor sin identificar"
          }
          cerrar={() => setSelectedDetail(null)}
          acciones={
            canWrite &&
            selectedDetail.estado === "borrador" && (
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => runAction(selectedDetail, "cancelar")}
                  className="min-h-11 flex-1 rounded-lg border border-red-200 px-3 font-semibold text-red-700 hover:bg-red-50 sm:flex-none"
                >
                  Cancelar compra
                </button>
                <button
                  type="button"
                  onClick={() => runAction(selectedDetail, "confirmar")}
                  className="min-h-11 flex-1 rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 sm:flex-none"
                >
                  Confirmar compra
                </button>
              </div>
            )
          }
        >
          {puedeVerFinanzas && (
            <dl className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-blue-950 sm:grid-cols-3">
              <div className="col-span-2 min-w-0 border-b border-blue-200 pb-3 sm:col-span-1 sm:border-b-0 sm:pb-0">
                <dt className="text-xs font-medium">Total estimado</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">
                  {formatMoney(selectedDetail.total_estimado, selectedDetail)}
                </dd>
              </div>
              <div className="min-w-0 sm:border-l sm:border-blue-200 sm:pl-4">
                <dt className="text-xs font-medium">Facturado</dt>
                <dd className="mt-1 text-base font-bold tabular-nums">
                  {selectedDetail.total_facturado == null
                    ? "Sin importe comparable"
                    : formatMoney(
                        selectedDetail.total_facturado,
                        selectedDetail,
                      )}
                </dd>
              </div>
              <div className="min-w-0 border-l border-blue-200 pl-3 sm:pl-4">
                <dt className="text-xs font-medium">Por facturar (estimado)</dt>
                <dd className="mt-1 text-base font-bold tabular-nums">
                  {selectedDetail.pendiente_facturacion_estimado == null
                    ? "Sin definir"
                    : formatMoney(
                        selectedDetail.pendiente_facturacion_estimado,
                        selectedDetail,
                      )}
                </dd>
              </div>
            </dl>
          )}
          <dl className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Fecha de compra</dt>
              <dd className="mt-1 font-semibold">
                {formatDate(selectedDetail.fecha_compra)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Modalidad</dt>
              <dd className="mt-1 font-semibold">
                {labelize(selectedDetail.modalidad)}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-xs text-slate-500">OC del proveedor</dt>
              <dd className="mt-1 font-semibold">
                {selectedDetail.oc_emitida ? (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        "/ordenes-compra/emitidas/" +
                          selectedDetail.oc_emitida?.id,
                      )
                    }
                    className="text-blue-700 hover:underline"
                  >
                    {selectedDetail.oc_emitida.numero || "Ver orden"}
                  </button>
                ) : (
                  "Sin vincular"
                )}
              </dd>
            </div>
          </dl>
          {selectedDetail.estado === "confirmada" && (
            <p className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-blue-900">
              <ShoppingBag size={17} className="mt-0.5 shrink-0" />
              Pendiente de recepción física. El stock y el Kardex se
              actualizarán al confirmar la recepción.
            </p>
          )}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <h3 className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 font-bold">
              Productos de la compra
              <span className="text-xs font-medium text-slate-500">
                {selectedDetail.items?.length || 0}{" "}
                {selectedDetail.items?.length === 1 ? "línea" : "líneas"}
              </span>
            </h3>
            <div className="divide-y divide-slate-200">
              {(selectedDetail.items || []).map((item) => {
                const req = item.requerimiento_compra_item?.requerimiento;
                const recibida = numberValue(item.cantidad_recibida);
                const solicitada = numberValue(item.cantidad);
                const completa = solicitada > 0 && recibida >= solicitada;
                return (
                  <article
                    key={item.id}
                    className="grid min-w-0 grid-cols-1 items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]"
                  >
                    <div className="min-w-0">
                      <h4 className="text-base font-bold">
                        {item.descripcion}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                        {req && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                "/compras/requerimientos?requerimiento_id=" +
                                  req.id,
                              )
                            }
                            className="py-1 text-blue-700 hover:underline"
                          >
                            {req.numero || "Ver requerimiento"}
                          </button>
                        )}
                        {req?.oc_recibida?.cotizacion_id && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                "/cotizaciones/" +
                                  req.oc_recibida?.cotizacion_id +
                                  "/view",
                              )
                            }
                            className="py-1 text-blue-700 hover:underline"
                          >
                            Cotización{" "}
                            {req.oc_recibida.cotizacion?.numero ||
                              "#" + req.oc_recibida.cotizacion_id}
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-slate-700">
                          Cantidad pedida <strong>{solicitada}</strong>
                        </span>
                        <span
                          className={
                            "rounded-lg px-2.5 py-1.5 " +
                            (completa
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-blue-50 text-blue-800")
                          }
                        >
                          Recibido{" "}
                          <strong>
                            {recibida} de {solicitada}
                          </strong>
                        </span>
                      </div>
                    </div>
                    {puedeVerFinanzas && (
                      <dl className="grid min-w-0 grid-cols-2 gap-3 border-t border-slate-100 pt-3 tabular-nums sm:max-w-80 sm:border-0 sm:pt-0 sm:text-right">
                        <div>
                          <dt className="text-xs text-slate-500">
                            Costo unitario estimado
                          </dt>
                          <dd className="mt-1 font-medium">
                            {formatMoney(
                              item.costo_unitario_estimado,
                              selectedDetail,
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Subtotal</dt>
                          <dd className="mt-1 font-bold">
                            {formatMoney(itemSubtotal(item), selectedDetail)}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </article>
                );
              })}
              {!selectedDetail.items?.length && (
                <p className="p-4 text-slate-500">Sin productos registrados.</p>
              )}
            </div>
          </section>
          {puedeVerFinanzas && Boolean(selectedDetail.comprobantes?.length) && (
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-2 font-bold">Comprobantes vinculados</h3>
              {selectedDetail.comprobantes?.map((factura) => (
                <p
                  key={factura.id}
                  className="flex flex-wrap justify-between gap-2 border-t py-2"
                >
                  <strong>
                    {factura.serie}-{factura.numero}
                  </strong>
                  <span className="text-slate-600">
                    {labelize(factura.estado)}
                  </span>
                </p>
              ))}
            </section>
          )}
          {selectedDetail.observacion && (
            <p className="whitespace-pre-wrap text-slate-600">
              <strong>Observación: </strong>
              {selectedDetail.observacion}
            </p>
          )}
        </DetalleAbastecimiento>
      )}
    </div>
  );
}
