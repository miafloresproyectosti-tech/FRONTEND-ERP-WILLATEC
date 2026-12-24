import { hasAnyExactPermission, purchaseOperationRoles } from "../../utils/permissions";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ClipboardList,
  FileText,
  FolderOpen,
  HandCoins,
  Home,
  KeyRound,
  Landmark,
  LogOut,
  Mail,
  Package,
  Calendar,
  Receipt,
  Server,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  UserCheck,
  Users,
  X,
} from "lucide-react";

import { useAuth } from "../../AuthContext";
import { featureFlags } from "../../config/featureFlags";
import {
  notificationService,
  NOTIFICATIONS_UPDATED_EVENT,
} from "../../services/notification.service";
import {
  getNotificationSectionKey,
  type NotificationSectionKey,
} from "../../utils/notificationSections";

interface SidebarProps {
  mobile?: boolean;
  onClose?: () => void;
}

const SIDEBAR_NOTIFICATION_POLL_MS = 60_000;

export default function Sidebar({ mobile = false, onClose }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, hasPermission } = useAuth();

  const [commercialOpen, setCommercialOpen] = useState(true);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [purchasesOpen, setPurchasesOpen] = useState(true);
  const [accountingOpen, setAccountingOpen] = useState(true);
  const [administrationOpen, setAdministrationOpen] = useState(true);
  const [seguimientoOpen, setSeguimientoOpen] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationCounts, setNotificationCounts] = useState<
    Partial<Record<NotificationSectionKey, number>>
  >({});
  const dropdownTimeoutRef = useRef<number | null>(null);
  const logoClickRef = useRef({ count: 0, timer: 0 });

  const showCommercialGroup =
    (hasPermission("cotizaciones") ||
      hasPermission("licitaciones") ||
      hasPermission("ordenes_compra") ||
      hasPermission("productos") ||
      hasPermission("clientes") ||
      hasPermission("proveedores") ||
      hasPermission("woocommerce"));
  const useGroupedNavigation = user?.role === "SUPERADMIN" || user?.role === "ADMIN";
  const isLogistica = user?.role === "LOGISTICA";
  const showRoleSpecificNavigation = isLogistica;

  const isActive = (path: string) => location.pathname === path;
  const closeMobile = () => {
    if (mobile) onClose?.();
  };

  const handleLogoClick = () => {
    window.clearTimeout(logoClickRef.current.timer);
    logoClickRef.current.count += 1;
    logoClickRef.current.timer = window.setTimeout(() => {
      logoClickRef.current.count = 0;
    }, 1200);
    if (logoClickRef.current.count >= 4) {
      logoClickRef.current.count = 0;
      closeMobile();
      navigate("/willa-snake");
    }
  };

  const itemClass = (path: string) =>
    `relative flex items-center gap-3 rounded-xl px-3 py-2.5 pr-10 text-sm transition-colors sm:text-[15px] ${
      isActive(path)
        ? "bg-blue-600 text-white shadow-md shadow-blue-950/30"
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
    }`;

  const subItemClass = (path: string) =>
    `relative flex items-center gap-3 rounded-lg px-3 py-2 pr-10 text-sm transition-colors ${
      isActive(path)
        ? "bg-blue-600 text-white shadow-md shadow-blue-950/30"
        : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
    }`;

  const notificationCount = (...keys: NotificationSectionKey[]) =>
    keys.reduce((total, key) => total + (notificationCounts[key] || 0), 0);

  const NotificationBadge = ({ count }: { count: number }) => {
    if (count <= 0) return null;

    return (
      <span
        className="absolute right-2.5 top-1/2 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-[#0b1220]"
        title={`${count} notificación${count === 1 ? "" : "es"} no leída${count === 1 ? "" : "s"}`}
      >
        {count > 99 ? "99+" : count}
      </span>
    );
  };

  const InlineNotificationBadge = ({ count }: { count: number }) => {
    if (count <= 0) return null;

    return (
      <span
        className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold leading-none text-white shadow-sm"
        title={`${count} notificación${count === 1 ? "" : "es"} no leída${count === 1 ? "" : "s"}`}
      >
        {count > 99 ? "99+" : count}
      </span>
    );
  };

  useEffect(() => {
    if (!user?.id) {
      setNotificationCounts({});
      return;
    }

    let cancelled = false;

    const loadCounts = async (force = false) => {
      try {
        const notifications = await notificationService.getNotifications({ force });
        if (cancelled) return;

        const counts = notifications
          .filter((notification) => !notification.read_at)
          .reduce<Partial<Record<NotificationSectionKey, number>>>((acc, notification) => {
            const key = getNotificationSectionKey(notification);
            acc[key] = (acc[key] || 0) + 1;
            return acc;
          }, {});

        setNotificationCounts(counts);
      } catch (error) {
        console.warn("No se pudieron cargar indicadores de notificaciones del sidebar:", error);
      }
    };

    void loadCounts();
    const intervalId = window.setInterval(() => void loadCounts(), SIDEBAR_NOTIFICATION_POLL_MS);
    const handleFocus = () => void loadCounts();
    const handleUpdated = () => void loadCounts(true);

    window.addEventListener("focus", handleFocus);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
    };
  }, [user?.id]);

  const formatLastLogin = (value?: string | null) => {
    if (!value) return "No disponible";

    const hasExplicitTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim());
    const localDateTimeMatch = value.match(
      /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/
    );

    if (localDateTimeMatch && !hasExplicitTimezone) {
      const [, year, month, day, hour, minute] = localDateTimeMatch;
      const date = new Date(Number(year), Number(month) - 1, Number(day));
      const formattedDate = date.toLocaleDateString("es-PE", {
        dateStyle: "long",
      });

      return `${formattedDate} a las ${hour}:${minute}`;
    }

    const date = new Date(value);
    return !Number.isNaN(date.getTime())
      ? date.toLocaleString("es-PE", {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "America/Lima",
        })
      : "No disponible";
  };

  const formattedLastLogin = formatLastLogin(user?.last_login_at);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Error al cerrar sesion:", error);
    }
  };

  const handleMouseEnter = () => {
    if (dropdownTimeoutRef.current) {
      clearTimeout(dropdownTimeoutRef.current);
    }
    setDropdownOpen(true);
  };

  const handleMouseLeave = () => {
    dropdownTimeoutRef.current = window.setTimeout(() => {
      setDropdownOpen(false);
    }, 300);
  };

  return (
    <>
      <aside className="flex h-full w-[min(74vw,248px)] flex-col justify-between border-r border-slate-800/80 bg-[#0b1220] p-3 text-white sm:p-4 lg:w-[248px] [&_nav_a]:px-3 [&_nav_a]:py-2.5 [&_nav_button]:px-3 [&_nav_button]:py-2.5">
        {/* TOP */}
        <div className="flex min-h-0 flex-col">
          {/* MOBILE CLOSE */}
          {mobile && (
            <div className="mb-3 flex justify-end lg:hidden">
              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"
                title="Cerrar menu"
              >
                <X size={20} />
              </button>
            </div>
          )}

          {/* LOGO */}
          <button
            type="button"
            onClick={handleLogoClick}
            className="mb-6 flex w-full justify-center rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Willatec"
          >
            <img
              src="/logoWILLATEC-white.png"
              alt="Willatec"
              className="h-12 object-contain sm:h-14"
            />
          </button>

          {/* MENU */}
          <nav className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
            {/* DASHBOARD */}
            {hasPermission("dashboard") && !isLogistica && (
              <Link to="/dashboard" onClick={closeMobile} className={itemClass("/dashboard")}>
                <Home size={20} />
                <span className="font-medium">Dashboard</span>
              </Link>
            )}

            {hasPermission("licitaciones") && !isLogistica && (
              <Link
                to="/seguimiento-licitaciones"
                onClick={closeMobile}
                className={itemClass("/seguimiento-licitaciones")}
              >
                <ClipboardList size={20} />
                <span className="font-medium">Oportunidades</span>
                <NotificationBadge count={notificationCount("oportunidades")} />
              </Link>
            )}


            {/* ✅ SUPERADMIN Y ADMIN */}
            {showCommercialGroup && useGroupedNavigation && !isLogistica && (
              // CARPETA COMERCIAL
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setCommercialOpen(!commercialOpen)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <FolderOpen size={20} />
                    <span className="font-medium uppercase">Comercial</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <InlineNotificationBadge
                      count={notificationCount("cotizaciones", "ordenes", "inventario", "usuarios")}
                    />
                    <ChevronDown
                      size={18}
                      className={`transition-transform ${
                        commercialOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {/* SUBMENU */}
                {commercialOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-slate-700 pl-2">
                    {/* COTIZACIONES */}
                    {hasPermission("cotizaciones") && (
                      <Link
                        to="/cotizaciones"
                        onClick={closeMobile}
                        className={subItemClass("/cotizaciones")}
                      >
                        <FileText size={18} />
                        Cotizaciones
                        <NotificationBadge count={notificationCount("cotizaciones")} />
                      </Link>
                    )}

                    {/* ORDENES */}
                    {hasPermission("ordenes_compra") && (
                      <>
                        <Link
                          to="/ordenes-compra"
                          onClick={closeMobile}
                          className={subItemClass("/ordenes-compra")}
                        >
                          <ShoppingCart size={18} />
                          Ordenes de Compra
                          <NotificationBadge count={notificationCount("ordenes")} />
                        </Link>
                      </>
                    )}

                    {/* PRODUCTOS */}
                    {hasPermission("productos") && (
                      <Link
                        to="/productos"
                        onClick={closeMobile}
                        className={subItemClass("/productos")}
                      >
                        <Package size={18} />
                        Productos
                        <NotificationBadge count={notificationCount("inventario")} />
                      </Link>
                    )}

                    {/* WOOCOMMERCE PEDIDOS */}
                    {hasPermission("woocommerce") && (
                      <Link
                        to="/woocommerce/pedidos"
                        onClick={closeMobile}
                        className={subItemClass("/woocommerce/pedidos")}
                      >
                        <ShoppingBag size={18} />
                        WooCommerce
                        <NotificationBadge count={notificationCount("ordenes")} />
                      </Link>
                    )}

                    {/* CLIENTES */}
                    {hasPermission("clientes") && (
                      <Link
                        to="/clientes"
                        onClick={closeMobile}
                        className={subItemClass("/clientes")}
                      >
                        <UserCheck size={18} />
                        Clientes
                        <NotificationBadge count={notificationCount("usuarios")} />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* NAVEGACION DIRECTA PARA ROLES OPERATIVOS */}
            {showCommercialGroup && !useGroupedNavigation && !isLogistica && (
              <>
                {hasPermission("productos") && (
                  <Link to="/productos" onClick={closeMobile} className={itemClass("/productos")}>
                    <Package size={20} />
                    <span className="font-medium">Productos</span>
                    <NotificationBadge count={notificationCount("inventario")} />
                  </Link>
                )}
                {hasPermission("clientes") && (
                  <Link to="/clientes" onClick={closeMobile} className={itemClass("/clientes")}>
                    <UserCheck size={20} />
                    <span className="font-medium">Clientes</span>
                    <NotificationBadge count={notificationCount("usuarios")} />
                  </Link>
                )}
                {hasPermission("cotizaciones") && (
                  <Link to="/cotizaciones" onClick={closeMobile} className={itemClass("/cotizaciones")}>
                    <FileText size={20} />
                    <span className="font-medium">Cotizaciones</span>
                    <NotificationBadge count={notificationCount("cotizaciones")} />
                  </Link>
                )}
                {hasPermission("ordenes_compra") && (
                  <>
                    <Link to="/ordenes-compra" onClick={closeMobile} className={itemClass("/ordenes-compra")}>
                      <ShoppingCart size={20} />
                      <span className="font-medium">Ordenes de Compra</span>
                      <NotificationBadge count={notificationCount("ordenes")} />
                    </Link>
                  </>
                )}
                {hasPermission("woocommerce") && (
                  <Link to="/woocommerce/pedidos" onClick={closeMobile} className={itemClass("/woocommerce/pedidos")}>
                    <ShoppingBag size={20} />
                    <span className="font-medium">WooCommerce</span>
                    <NotificationBadge count={notificationCount("ordenes")} />
                  </Link>
                )}
              </>
            )}

            {/* ✅ VENTAS NORMAL */}
            {showRoleSpecificNavigation && user?.role === "VENTAS" && (
              <>
                <Link
                  to="/productos"
                  onClick={closeMobile}
                  className={itemClass("/productos")}
                >
                  <Package size={20} />
                  <span className="font-medium">Productos</span>
                  <NotificationBadge count={notificationCount("inventario")} />
                </Link>

                <Link
                  to="/clientes"
                  onClick={closeMobile}
                  className={itemClass("/clientes")}
                >
                  <UserCheck size={20} />
                  <span className="font-medium">Clientes</span>
                  <NotificationBadge count={notificationCount("usuarios")} />
                </Link>

                <Link
                  to="/cotizaciones"
                  onClick={closeMobile}
                  className={itemClass("/cotizaciones")}
                >
                  <FileText size={20} />
                  <span className="font-medium">Cotizaciones</span>
                  <NotificationBadge count={notificationCount("cotizaciones")} />
                </Link>

                <Link
                  to="/ordenes-compra"
                  onClick={closeMobile}
                  className={itemClass("/ordenes-compra")}
                >
                  <ShoppingCart size={20} />
                  <span className="font-medium">Ordenes de Compra</span>
                  <NotificationBadge count={notificationCount("ordenes")} />
                </Link>
              </>
            )}

            {showRoleSpecificNavigation && user?.role === "SOPORTE" && (
              <Link
                to="/productos"
                onClick={closeMobile}
                className={itemClass("/productos")}
              >
                <Package size={20} />
                <span className="font-medium">Productos</span>
                <NotificationBadge count={notificationCount("inventario")} />
              </Link>
            )}

            {showRoleSpecificNavigation && user?.role === "LOGISTICA" && (
              <>
                <Link
                  to="/productos"
                  onClick={closeMobile}
                  className={itemClass("/productos")}
                >
                  <Package size={20} />
                  <span className="font-medium">Productos</span>
                  <NotificationBadge count={notificationCount("inventario")} />
                </Link>

                <Link
                  to="/inventario/movimientos"
                  onClick={closeMobile}
                  className={itemClass("/inventario/movimientos")}
                >
                  <ClipboardList size={20} />
                  <span className="font-medium">KARDEX</span>
                  <NotificationBadge count={notificationCount("inventario")} />
                </Link>

                <Link
                  to="/ordenes-compra"
                  onClick={closeMobile}
                  className={itemClass("/ordenes-compra")}
                >
                  <ShoppingCart size={20} />
                  <span className="font-medium">Ordenes de Compra</span>
                  <NotificationBadge count={notificationCount("ordenes")} />
                </Link>

                <Link
                  to="/woocommerce/pedidos"
                  onClick={closeMobile}
                  className={itemClass("/woocommerce/pedidos")}
                >
                  <ShoppingBag size={20} />
                  <span className="font-medium">WooCommerce</span>
                  <NotificationBadge count={notificationCount("ordenes")} />
                </Link>
              </>
            )}

            {showRoleSpecificNavigation && user?.role === "CONTABILIDAD" && (
              <>
                <Link
                  to="/cotizaciones"
                  onClick={closeMobile}
                  className={itemClass("/cotizaciones")}
                >
                  <FileText size={20} />
                  <span className="font-medium">Cotizaciones</span>
                  <NotificationBadge count={notificationCount("cotizaciones")} />
                </Link>

                <Link
                  to="/ordenes-compra"
                  onClick={closeMobile}
                  className={itemClass("/ordenes-compra")}
                >
                  <ShoppingCart size={20} />
                  <span className="font-medium">Ordenes de Compra</span>
                  <NotificationBadge count={notificationCount("ordenes")} />
                </Link>
              </>
            )}

            {hasPermission("compras") && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setPurchasesOpen(!purchasesOpen)}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-gray-300 transition hover:bg-gray-900 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <ShoppingBag size={20} />
                    <span className="font-medium uppercase">Abastecimiento</span>
                  </div>

                  <ChevronDown
                    size={18}
                    className={`transition-transform ${
                      purchasesOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {purchasesOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-gray-800 pl-2">
                    {hasAnyExactPermission(user, "ordenes_compra.requerimientos") && (<Link
                      to="/compras/requerimientos"
                      onClick={closeMobile}
                      className={subItemClass("/compras/requerimientos")}
                    >
                      <ClipboardList size={18} />
                      Requerimientos
                    </Link>)}

                    <Link
                      to="/compras"
                      onClick={closeMobile}
                      className={subItemClass("/compras")}
                    >
                      <ShoppingBag size={18} />
                      Órdenes a proveedores
                    </Link>

                    <Link
                      to="/compras/recepciones"
                      onClick={closeMobile}
                      className={subItemClass("/compras/recepciones")}
                    >
                      <Package size={18} />
                      Recepciones
                    </Link>

                    {purchaseOperationRoles.includes(user?.role ?? "") && (<Link
                      to="/compras/sobrecompras"
                      onClick={closeMobile}
                      className={subItemClass("/compras/sobrecompras")}
                    >
                      <ShieldCheck size={18} />
                      Sobrecompras
                    </Link>)}

                    {hasAnyExactPermission(user, "contabilidad.alertas", "compras") && (<Link
                      to="/operaciones/alertas"
                      onClick={closeMobile}
                      className={subItemClass("/operaciones/alertas")}
                    >
                      <ShieldCheck size={18} />
                      Alertas
                    </Link>)}
                  </div>
                )}
              </div>
            )}


            {hasPermission("proveedores") && (
              <Link to="/proveedores" onClick={closeMobile} className={itemClass("/proveedores")}>
                <ShoppingBag size={20} />
                <span className="font-medium uppercase">Proveedores</span>
              </Link>
            )}

            {hasPermission("contabilidad" ) && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setAccountingOpen(!accountingOpen)}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-gray-300 transition hover:bg-gray-900 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <Receipt size={20} />
                    <span className="font-medium uppercase">Contabilidad</span>
                  </div>

                  <ChevronDown
                    size={18}
                    className={`transition-transform ${
                      accountingOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {accountingOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-gray-800 pl-2">
                    {hasAnyExactPermission(user, "contabilidad.comprobantes", "contabilidad") && (<Link
                      to="/contabilidad/comprobantes"
                      onClick={closeMobile}
                      className={subItemClass("/contabilidad/comprobantes")}
                    >
                      <Receipt size={18} />
                      Comprobantes
                    </Link>)}

                    {hasAnyExactPermission(user, "contabilidad.cxp", "contabilidad") && (<Link
                      to="/contabilidad/cuentas-por-pagar"
                      onClick={closeMobile}
                      className={subItemClass("/contabilidad/cuentas-por-pagar")}
                    >
                      <HandCoins size={18} />
                      Compras
                    </Link>)}

                    {hasAnyExactPermission(user, "contabilidad.cxc", "contabilidad") && (<Link
                      to="/contabilidad/cuentas-por-cobrar"
                      onClick={closeMobile}
                      className={subItemClass("/contabilidad/cuentas-por-cobrar")}
                    >
                      <Landmark size={18} />
                      Ventas
                    </Link>)}

                    {hasAnyExactPermission(user, "contabilidad.cheques") && (<Link
                      to="/contabilidad/cheques"
                      onClick={closeMobile}
                      className={subItemClass("/contabilidad/cheques")}
                    >
                      <HandCoins size={18} />
                      Cheques
                    </Link>)}
                  </div>
                )}
              </div>
            )}

            {hasPermission("servicios") && useGroupedNavigation && !isLogistica && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setServicesOpen(!servicesOpen)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <Server size={20} />
                    <span className="font-medium uppercase">Servicios</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <InlineNotificationBadge count={notificationCount("servicios")} />
                    <ChevronDown
                      size={18}
                      className={`transition-transform ${
                        servicesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {servicesOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-slate-700 pl-2">
                    <Link
                      to="/servicios/licencias"
                      onClick={closeMobile}
                      className={subItemClass("/servicios/licencias")}
                    >
                      <KeyRound size={18} />
                      Licencias
                      <NotificationBadge count={notificationCount("servicios")} />
                    </Link>

                    <Link
                      to="/servicios/hosting"
                      onClick={closeMobile}
                      className={subItemClass("/servicios/hosting")}
                    >
                      <Server size={18} />
                      Hosting
                      <NotificationBadge count={notificationCount("servicios")} />
                    </Link>
                  </div>
                )}
              </div>
            )}

            {hasPermission("servicios") && !useGroupedNavigation && !isLogistica && (
              <>
                <Link to="/servicios/licencias" onClick={closeMobile} className={itemClass("/servicios/licencias")}>
                  <KeyRound size={20} />
                  <span className="font-medium">Licencias</span>
                  <NotificationBadge count={notificationCount("servicios")} />
                </Link>
                <Link to="/servicios/hosting" onClick={closeMobile} className={itemClass("/servicios/hosting")}>
                  <Server size={20} />
                  <span className="font-medium">Hosting</span>
                  <NotificationBadge count={notificationCount("servicios")} />
                </Link>
              </>
            )}

            {featureFlags.soporteTi && hasPermission("soporte_ti") && !isLogistica && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setSupportOpen(!supportOpen)}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-gray-300 transition hover:bg-gray-900 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <ShieldCheck size={20} />
                    <span className="font-medium uppercase">Soporte TI</span>
                  </div>

                  <ChevronDown
                    size={18}
                    className={`transition-transform ${
                      supportOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {supportOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-gray-800 pl-2">
                    <Link
                      to="/soporte"
                      onClick={closeMobile}
                      className={subItemClass("/soporte")}
                    >
                      <Home size={18} />
                      Dashboard
                    </Link>

                    <Link
                      to="/soporte/tickets"
                      onClick={closeMobile}
                      className={subItemClass("/soporte/tickets")}
                    >
                      <FileText size={18} />
                      Tickets
                    </Link>

                    <Link
                      to="/soporte/equipo-garantia"
                      onClick={closeMobile}
                      className={subItemClass("/soporte/equipo-garantia")}
                    >
                      <ShieldCheck size={18} />
                      Equipo / Garantia
                    </Link>
                  </div>
                )}
              </div>
            )}

            {featureFlags.controlAdm && hasPermission("control_pagos") && !isLogistica && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setAdministrationOpen(!administrationOpen)}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-gray-300 transition hover:bg-gray-900 hover:text-white"
                >
                  <div className="flex items-center gap-3">
                    <Landmark size={20} />
                    <span className="font-medium uppercase">Control ADM</span>
                  </div>

                  <ChevronDown
                    size={18}
                    className={`transition-transform ${
                      administrationOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {administrationOpen && (
                  <div className="ml-2 mt-1.5 flex flex-col gap-1 border-l border-gray-800 pl-2">
                    <Link
                      to="/administracion/control-pagos/facturas-clientes"
                      onClick={closeMobile}
                      className={subItemClass(
                        "/administracion/control-pagos/facturas-clientes"
                      )}
                    >
                      <Receipt size={18} />
                      Pago Facturas Clientes
                    </Link>

                    <Link
                      to="/administracion/control-pagos/pagos-proveedores"
                      onClick={closeMobile}
                      className={subItemClass(
                        "/administracion/control-pagos/pagos-proveedores"
                      )}
                    >
                      <HandCoins size={18} />
                      Pagos Proveedores
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* USUARIOS */}
            {hasPermission("usuarios") && !isLogistica && (
              <Link
                to="/usuarios"
                onClick={closeMobile}
                className={itemClass("/usuarios")}
              >
                <Users size={20} />
                <span className="font-medium">Usuarios</span>
                <NotificationBadge count={notificationCount("usuarios")} />
              </Link>
            )}

            {/* AUDITORIA */}
            {hasPermission("auditoria") && !isLogistica && (
              <Link
                to="/auditoria"
                onClick={closeMobile}
                className={itemClass("/auditoria")}
              >
                <ShieldCheck size={20} />
                <span className="font-medium">Auditoria</span>
                <NotificationBadge count={notificationCount("usuarios")} />
              </Link>
            )}

            {hasPermission("inventario") && !isLogistica && (
              <Link
                to="/inventario/movimientos"
                onClick={closeMobile}
                className={itemClass("/inventario/movimientos")}
              >
                <ClipboardList size={20} />
                <span className="font-medium">KARDEX</span>
                <NotificationBadge count={notificationCount("inventario")} />
              </Link>
            )}
          </nav>
        </div>

        {/* BOTTOM */}
        <div
          className="sticky bottom-0 space-y-3 bg-[#0b1220] pt-5"
          onMouseLeave={handleMouseLeave}
        >
          {/* USER */}
          <div
            onMouseEnter={handleMouseEnter}
            className="relative z-10 w-full rounded-xl border border-slate-800 bg-slate-900/80 p-3 transition hover:border-slate-700 hover:bg-slate-800"
          >
            <button
              type="button"
              onClick={() => setDropdownOpen((current) => !current)}
              className="flex w-full items-center gap-3 text-left transition hover:opacity-80"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-base font-bold shadow-sm shadow-blue-950/40">
                {user?.name?.charAt(0).toUpperCase() || "M"}
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {user?.name || "Usuario"}
                </p>
                <p className="truncate text-xs text-slate-400">{user?.role}</p>
              </div>
            </button>

            {dropdownOpen && (
              <div className="absolute bottom-full left-0 right-0 z-20 mb-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl">
                <div className="border-b border-slate-700 px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Sesion actual
                  </p>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    {user?.email || "No disponible"}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Ultimo acceso: {formattedLastLogin}
                  </p>
                </div>
                <Link
                  to="/configuracion"
                  onClick={closeMobile}
                  className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
                >
                  <Settings size={18} />
                  Configuracion
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-400 transition hover:bg-red-500/10"
                >
                  <LogOut size={18} />
                  Cerrar sesion
                </button>
              </div>
            )}
          </div>

        </div>
      </aside>

      {/* MODAL PERFIL */}
      {false && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/50 bg-gradient-to-br from-white to-gray-50 p-6 shadow-2xl sm:p-8">
          {/* HEADER */}
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-800 sm:text-2xl">
                Mi Perfil
              </h2>

              <button
                type="button"
                onClick={() => setDropdownOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 transition hover:bg-gray-200"
              >
                <X size={20} className="text-gray-600" />
              </button>
            </div>

            {/* INFO */}
            <div className="mb-8 flex flex-col items-center border-b border-gray-200 pb-8">
              <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-blue-600 text-3xl font-bold text-white">
                {user?.name?.charAt(0).toUpperCase() || "M"}
              </div>

              <h3 className="text-center text-xl font-bold text-gray-800">
                {user?.name || "Usuario"}
              </h3>

              <p className="mt-1 text-center text-sm font-semibold text-blue-600">
                {user?.role === "SUPERADMIN"
                  ? "👑 Superadministrador"
                  : user?.role === "ADMIN"
                  ? "Administracion"
                  : user?.role || "Usuario"}
              </p>
            </div>

            {/* DATOS */}
            <div className="mb-8 space-y-4">
              <div className="flex items-center gap-3 rounded-2xl bg-gray-100 p-3">
                <Mail size={18} className="shrink-0 text-blue-600" />

                <div className="min-w-0">
                  <p className="text-xs text-gray-500">Correo</p>
                  <p className="truncate text-sm font-medium text-gray-800">
                    {user?.email || "No disponible"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-gray-100 p-3">
                <Calendar size={18} className="shrink-0 text-green-600" />

                <div className="min-w-0">
                  <p className="text-xs text-gray-500">Ultimo acceso</p>
                  <p className="text-sm font-medium text-gray-800">
                    {formattedLastLogin}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 font-medium text-white shadow-md transition hover:bg-red-700"
            >
              <LogOut size={18} />
              Cerrar Sesion
            </button>
          </div>
        </div>
      )}
    </>
  );
}
