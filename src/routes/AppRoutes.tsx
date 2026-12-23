import { purchaseOperationRoles } from "../utils/permissions";
import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import MainLayout from "../components/layout/MainLayout";
import { ProtectedRoute } from "../components/layout/ProtectedRoute";
import { featureFlags } from "../config/featureFlags";

import LoginPage from "../pages/LoginPage";
import ChangePasswordPage from "../pages/ChangePasswordPage";
import TwoFactorChallengePage from "../pages/TwoFactorChallengePage";
import NotAuthorized from "../pages/NotAuthorized";
import SystemStatusPage from "../components/SystemStatusPage";

import { useAuth } from "../AuthContext";

const Dashboard = lazy(() => import("../pages/Dashboard"));
const Clientes = lazy(() => import("../pages/Clientes"));
const Productos = lazy(() => import("../pages/Productos"));
const Cotizaciones = lazy(() => import("../pages/Cotizaciones"));
const SeguimientoLicitaciones = lazy(() => import("../pages/SeguimientoLicitaciones"));
const CotizacionDetail = lazy(() =>
  import("../pages/CotizacionDetail").then((module) => ({
    default: module.CotizacionDetail,
  }))
);
const Usuarios = lazy(() => import("../pages/Usuarios"));
const Configuracion = lazy(() => import("../pages/Configuracion"));
const Auditoria = lazy(() => import("../pages/Auditoria"));
const InventarioMovimientos = lazy(() => import("../pages/InventarioMovimientos"));
const OrdenesCompraPage = lazy(() => import("../pages/OrdenesCompraPage"));
const OrdenCompraDetail = lazy(() => import("../pages/OrdenCompraDetail"));
const RequerimientosCompra = lazy(() => import("../pages/RequerimientosCompra"));
const Compras = lazy(() => import("../pages/Compras"));
const RecepcionesCompra = lazy(() => import("../pages/RecepcionesCompra"));
const SolicitudesSobrecompra = lazy(() => import("../pages/SolicitudesSobrecompra"));
const Proveedores = lazy(() => import("../pages/Proveedores"));
const Comprobantes = lazy(() => import("../pages/Comprobantes"));
const CuentasPorPagar = lazy(() => import("../pages/CuentasPorPagar"));
const CuentasPorCobrar = lazy(() => import("../pages/CuentasPorCobrar"));
const Cheques = lazy(() => import("../pages/Cheques"));
const AlertasOperativas = lazy(() => import("../pages/AlertasOperativas"));
const Notificaciones = lazy(() => import("../pages/Notificaciones"));
const WooCommercePedidos = lazy(() => import("../pages/WooCommercePedidos"));
const WillaSnake = lazy(() => import("../pages/WillaSnake"));
const Capacitacion = lazy(() => import("../pages/Capacitacion"));

// 🆕 SERVICIOS
import Licencias from "../pages/Servicios/Licencias";
import Hosting from "../pages/Servicios/Hosting";

// 🆕 HELP DESK (SOPORTE TI)
import DashboardSoporte from "../modules/helpdesk/DashboardSoporte";
import Tickets from "../modules/helpdesk/Tickets";
import EquipoGarantia from "../modules/helpdesk/EquipoGarantia";

// 🆕 CONTROL PAGO PROVEEDORES


function HomeRedirect() {
  const { user, loading, hasPermission } = useAuth();

  if (loading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const destinations = [
    { permission: "cotizaciones", path: "/cotizaciones" },
    { permission: "dashboard", path: "/dashboard" },
    { permission: "licitaciones", path: "/seguimiento-licitaciones" },
    { permission: "clientes", path: "/clientes" },
    { permission: "productos", path: "/productos" },
    { permission: "ordenes_compra", path: "/ordenes-compra" },
    { permission: "inventario", path: "/inventario/movimientos" },
    { permission: "servicios", path: "/servicios/licencias" },
    { permission: "usuarios", path: "/usuarios" },
    { permission: "configuracion", path: "/configuracion" },
    { permission: "auditoria", path: "/auditoria" },
  ];

  const destination = destinations.find(({ permission }) =>
    hasPermission(permission)
  );

  if (!destination) {
    return <Navigate to="/not-authorized" replace />;
  }

  return <Navigate to={destination.path} replace />;
}


export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>

        {/* LOGIN */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/two-factor" element={<TwoFactorChallengePage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        

        {/* RUTAS PROTEGIDAS */}
        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >

        {/* REDIRECCIÓN INICIAL */}
        <Route path="/" element={<HomeRedirect />} />

        {/* DASHBOARD */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredPermission="dashboard">
              <Dashboard />
            </ProtectedRoute>
          }
        />

          <Route path="/not-authorized" element={<NotAuthorized />} />

          {/* NOTIFICACIONES */}
          <Route path="/notificaciones" element={<Notificaciones />} />

          <Route path="/capacitacion" element={<Capacitacion />} />

          {/* MÓDULOS ERP */}
          <Route
            path="/productos"
            element={
              <ProtectedRoute requiredPermission="productos">
                <Productos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clientes"
            element={
              <ProtectedRoute requiredPermission="clientes">
                <Clientes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cotizaciones"
            element={
              <ProtectedRoute requiredPermission="cotizaciones">
                <Cotizaciones />
              </ProtectedRoute>
            }
          />
          <Route
            path="/seguimiento-licitaciones"
            element={
              <ProtectedRoute requiredPermission="licitaciones">
                <SeguimientoLicitaciones />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cotizaciones/new"
            element={
              <ProtectedRoute requiredPermission="cotizaciones">
                <CotizacionDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cotizaciones/:id/edit"
            element={
              <ProtectedRoute requiredPermission="cotizaciones">
                <CotizacionDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cotizaciones/:id/view"
            element={
              <ProtectedRoute requiredPermission="cotizaciones">
                <CotizacionDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cotizaciones/modificaciones/:modificacionId/edit"
            element={
              <ProtectedRoute requiredPermission="cotizaciones">
                <CotizacionDetail />
              </ProtectedRoute>
            }
          />

          {/* ÓRDENES DE COMPRA */}
          <Route
            path="/ordenes-compra"
            element={
              <ProtectedRoute requiredPermission="ordenes_compra">
                <OrdenesCompraPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ordenes-compra/nueva"
            element={
              <ProtectedRoute requiredPermission="ordenes_compra">
                <OrdenesCompraPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ordenes-compra/recibidas/:ocId"
            element={
              <ProtectedRoute requiredPermission="ordenes_compra">
                <OrdenesCompraPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ordenes-compra/emitidas/:ocId"
            element={
              <ProtectedRoute requiredPermission="ordenes_compra">
                <OrdenesCompraPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ordenes-compra/:id"
            element={
              <ProtectedRoute requiredPermission="ordenes_compra">
                <OrdenCompraDetail />
              </ProtectedRoute>
            }
          />

          {/* 🆕 SERVICIOS ERP */}
          <Route
            path="/servicios/licencias"
            element={
              <ProtectedRoute requiredPermission="servicios">
                <Licencias />
              </ProtectedRoute>
            }
          />
          <Route
            path="/servicios/hosting"
            element={
              <ProtectedRoute requiredPermission="servicios">
                <Hosting />
              </ProtectedRoute>
            }
          />

          {/* 🆕 SOPORTE TI (HELP DESK) */}
          {featureFlags.soporteTi && (
            <>
              <Route
                path="/soporte"
                element={
                  <ProtectedRoute requiredPermission="soporte_ti">
                    <DashboardSoporte />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/soporte/tickets"
                element={
                  <ProtectedRoute requiredPermission="soporte_ti">
                    <Tickets />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/soporte/equipo-garantia"
                element={
                  <ProtectedRoute requiredPermission="soporte_ti">
                    <EquipoGarantia />
                  </ProtectedRoute>
                }
              />
            </>
          )}

          {/* ADMIN */}
          <Route
            path="/usuarios"
            element={
              <ProtectedRoute requiredPermission="usuarios">
                <Usuarios />
              </ProtectedRoute>
            }
          />

          <Route
            path="/configuracion"
            element={
              <ProtectedRoute requiredPermission="configuracion">
                <Configuracion />
              </ProtectedRoute>
            }
          />
          <Route path="/administracion/control-pagos/facturas-clientes" element={<Navigate to="/contabilidad/cuentas-por-cobrar" replace />} />
          <Route path="/administracion/control-pagos/pagos-proveedores" element={<Navigate to="/contabilidad/cuentas-por-pagar" replace />} />

          {/* AUDITORÍA */}
          <Route
            path="/auditoria"
            element={
              <ProtectedRoute requiredPermission="auditoria">
                <Auditoria />
              </ProtectedRoute>
            }
          />

          <Route
            path="/inventario/movimientos"
            element={
              <ProtectedRoute requiredPermission="inventario">
                <InventarioMovimientos />
              </ProtectedRoute>
            }
          />

          <Route
            path="/woocommerce/pedidos"
            element={
              <ProtectedRoute requiredPermission="woocommerce">
                <WooCommercePedidos />
              </ProtectedRoute>
            }
          />

          <Route
            path="/willa-snake"
            element={
              <ProtectedRoute>
                <WillaSnake />
              </ProtectedRoute>
            }
          />

          <Route
            path="/compras/requerimientos"
            element={
              <ProtectedRoute anyExactPermission={["ordenes_compra.requerimientos"]}>
                <RequerimientosCompra />
              </ProtectedRoute>
            }
          />

          <Route
            path="/compras"
            element={
              <ProtectedRoute requiredPermission="compras">
                <Compras />
              </ProtectedRoute>
            }
          />

          <Route
            path="/compras/recepciones"
            element={
              <ProtectedRoute requiredPermission="compras">
                <RecepcionesCompra />
              </ProtectedRoute>
            }
          />

          <Route path="/ordenes-compra/atenciones" element={<Navigate to="/ordenes-compra" replace />} />
          <Route path="/compras/sobrecompras" element={<ProtectedRoute allowedRoles={purchaseOperationRoles}><SolicitudesSobrecompra /></ProtectedRoute>} />

          <Route
            path="/proveedores"
            element={
              <ProtectedRoute requiredPermission="proveedores">
                <Proveedores />
              </ProtectedRoute>
            }
          />

          <Route
            path="/contabilidad/comprobantes"
            element={
              <ProtectedRoute anyExactPermission={["contabilidad.comprobantes", "contabilidad"]}>
                <Comprobantes />
              </ProtectedRoute>
            }
          />

          <Route
            path="/contabilidad/cuentas-por-pagar"
            element={
              <ProtectedRoute anyExactPermission={["contabilidad.cxp", "contabilidad"]}>
                <CuentasPorPagar />
              </ProtectedRoute>
            }
          />

          <Route
            path="/contabilidad/cuentas-por-cobrar"
            element={
              <ProtectedRoute anyExactPermission={["contabilidad.cxc", "contabilidad"]}>
                <CuentasPorCobrar />
              </ProtectedRoute>
            }
          />

          <Route
            path="/contabilidad/cheques"
            element={
              <ProtectedRoute anyExactPermission={["contabilidad.cheques"]}>
                <Cheques />
              </ProtectedRoute>
            }
          />

          <Route
            path="/operaciones/alertas"
            element={
              <ProtectedRoute anyExactPermission={["contabilidad.alertas", "compras"]}>
                <AlertasOperativas />
              </ProtectedRoute>
            }
          />

        </Route>

        {/* REDIRECCIÓN GLOBAL */}
        <Route path="*" element={<SystemStatusPage kind="not-found" />} />

        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
