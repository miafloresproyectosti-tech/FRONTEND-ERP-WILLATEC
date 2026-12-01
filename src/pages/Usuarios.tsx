import { useState, useEffect } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  Key,
  ShieldCheck,
  ShieldAlert,
  Download,
  Users as UsersIcon,
  Power,
} from "lucide-react";
import { useAuth } from "../AuthContext";
import {
  getUsers,
  getRoles,
  createUser,
  updateUser,
  deleteUser,
  deactivateUser,
  activateUser,
  resetPassword,
  resetUserTwoFactor,
  regenerateUserRecoveryCodes,
  getRolesPermissionsConfig,
  updateRolePermissions,
  createRole,
  updateRole,
  deleteRole,
  type User as ApiUser,
  type CreateUserData,
  type UpdateUserData,
  type PermissionCatalogItem,
  type RoleWithPermissions,
} from "../services/usuario.service";
import TempPasswordModal from "../components/ui/TempPasswordModal";
import { useNotifications } from "../NotificationContext";
import PageSizeSelect from "../components/ui/PageSizeSelect";

interface User {
  id: number;
  name: string;
  nombres: string;
  apellidos: string;
  email: string;
  role: string;
  status: "activo" | "inactivo";
  area:
    | "comercial"
    | "soporte"
    | "administracion"
    | "logistica"
    | "contabilidad";
  telefono?: string;
  dni?: string;
  cargo?: string;
  twoFactorEnabled: boolean;
  requiresPasswordChange: boolean;
  lastLoginAt?: string | null;
}

export default function Usuarios() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterEstado, setFilterEstado] = useState<string>("");

  const [usuarioSeleccionado, setUsuarioSeleccionado] = useState({
    id: null as number | null,
    name: "",
    nombres: "",
    apellidos: "",
    email: "",
    role: "VENTAS",
    status: "activo" as "activo" | "inactivo",
    area: "comercial" as
      | "comercial"
      | "soporte"
      | "administracion"
      | "logistica"
      | "contabilidad",
    telefono: "",
    dni: "",
    cargo: "",
    password: "",
    password_confirmation: "",
  });

  const [usuarioAEliminar, setUsuarioAEliminar] = useState<User | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [showTempModal, setShowTempModal] = useState(false);
  const [activeTab, setActiveTab] = useState<"usuarios" | "roles">("usuarios");
  const [rolesConfig, setRolesConfig] = useState<RoleWithPermissions[]>([]);
  const [permissionsCatalog, setPermissionsCatalog] = useState<PermissionCatalogItem[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [savingRoleId, setSavingRoleId] = useState<number | null>(null);
  const [resettingUserId, setResettingUserId] = useState<number | null>(null);
  const [securityTarget, setSecurityTarget] = useState<User | null>(null);
  const [securityAction, setSecurityAction] = useState<"reset_2fa" | "recovery_codes">("reset_2fa");
  const [securityPassword, setSecurityPassword] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [securityReason, setSecurityReason] = useState("");
  const [securityLoading, setSecurityLoading] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [expandedRoles, setExpandedRoles] = useState<number[]>([]);
  const [expandedModules, setExpandedModules] = useState<string[]>([]);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleEditing, setRoleEditing] = useState<RoleWithPermissions | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleSaving, setRoleSaving] = useState(false);

  const toggleExpandedRole = (roleId: number) => {
    setExpandedRoles((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : [...prev, roleId]
    );
  };

  const toggleExpandedModule = (moduleKey: string) => {
    setExpandedModules((prev) =>
      prev.includes(moduleKey)
        ? prev.filter((key) => key !== moduleKey)
        : [...prev, moduleKey]
    );
  };
  const { showToast } = useNotifications();

  // Cargar usuarios al montar el componente
  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (user?.role === "SUPERADMIN") {
      void loadRolesPermissions();
    }
  }, [user?.role]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const apiUsers = await getUsers();
      const formattedUsers: User[] = apiUsers.map((apiUser: ApiUser) => ({
        id: apiUser.id,
        name: `${apiUser.nombres} ${apiUser.apellidos}`.trim(),
        nombres: apiUser.nombres,
        apellidos: apiUser.apellidos,
        email: apiUser.email,
        role:
          apiUser.roles && apiUser.roles.length > 0
            ? apiUser.roles[0].name.toUpperCase()
            : "VENTAS",
        status: apiUser.activo ? "activo" : "inactivo",
        area: getAreaFromRole(
          apiUser.roles && apiUser.roles.length > 0
            ? apiUser.roles[0].name
            : "VENTAS",
        ),
        telefono: apiUser.profile?.telefono || "",
        dni: apiUser.profile?.dni || "",
        cargo: apiUser.profile?.cargo || "",
        twoFactorEnabled: Boolean(apiUser.two_factor_enabled ?? apiUser.two_factor_confirmed_at),
        requiresPasswordChange: Boolean(apiUser.requires_password_change),
        lastLoginAt: apiUser.last_login_at || null,
      }));
      setUsers(formattedUsers);
    } catch (error) {
      console.error("Error al cargar usuarios:", error);
    } finally {
      setLoading(false);
    }
  };

  const getAreaFromRole = (
    role: string,
  ):
    | "comercial"
    | "soporte"
    | "administracion"
    | "logistica"
    | "contabilidad" => {
    switch (role.toUpperCase()) {
      case "VENTAS":
        return "comercial";
      case "SOPORTE":
        return "soporte";
      case "LOGISTICA":
        return "logistica";
      case "CONTABILIDAD":
        return "contabilidad";
      case "ADMIN":
      case "SUPERADMIN":
        return "administracion";
      default:
        return "comercial";
    }
  };

  const getRoleIdFromName = (roleName: string): number => {
    switch (roleName.toUpperCase()) {
      case "SUPERADMIN":
        return 1;
      case "ADMIN":
        return 2;
      case "VENTAS":
        return 3;
      case "SOPORTE":
        return 4;
      case "LOGISTICA":
        return 5;
      case "CONTABILIDAD":
        return 6;
      default:
        return 3;
    }
  };

  // Filtrar usuarios por búsqueda y área
  const usuariosFiltrados = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesEstado = !filterEstado || u.status === filterEstado;
    return matchesSearch && matchesEstado;
  });

  // PAGINACION
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = usuariosFiltrados.slice(
    indexOfFirstItem,
    indexOfLastItem,
  );
  const totalPages = Math.ceil(usuariosFiltrados.length / itemsPerPage);
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterEstado, itemsPerPage, searchTerm]);

  // Actualizar área automáticamente cuando cambia el rol
  useEffect(() => {
    if (usuarioSeleccionado.role) {
      const nuevaArea = getAreaFromRole(usuarioSeleccionado.role);
      setUsuarioSeleccionado((prev) => ({
        ...prev,
        area: nuevaArea,
      }));
    }
  }, [usuarioSeleccionado.role]);

  const handleNuevo = () => {
    if (user?.role !== "SUPERADMIN") return;
    setUsuarioSeleccionado({
      id: null,
      name: "",
      nombres: "",
      apellidos: "",
      email: "",
      role: "VENTAS",
      status: "activo",
      area: "comercial", // Área por defecto
      telefono: "",
      dni: "",
      cargo: "",
      password: "",
      password_confirmation: "",
    });
    setModoEdicion(false);
    setOpenModal(true);
  };

  const handleEditar = (usuario: User) => {
    if (user?.role !== "SUPERADMIN") return;

    const nombres = usuario.nombres || usuario.name.split(" ")[0] || "";
    const apellidos =
      usuario.apellidos || usuario.name.split(" ").slice(1).join(" ") || "";

    setUsuarioSeleccionado({
      id: usuario.id,
      name: `${nombres} ${apellidos}`.trim(),
      nombres,
      apellidos,
      email: usuario.email,
      role: usuario.role,
      status: usuario.status,
      area: usuario.area,
      telefono: usuario.telefono || "",
      dni: usuario.dni || "",
      cargo: usuario.cargo || "",
      password: "",
      password_confirmation: "",
    });
    setModoEdicion(true);
    setOpenModal(true);
  };

  const handleEliminar = (usuario: User) => {
    if (user?.role !== "SUPERADMIN") return;
    setUsuarioAEliminar(usuario);
  };

  const handleCambiarEstado = async (usuario: User) => {
    if (user?.role !== "SUPERADMIN") return;

    const activar = usuario.status === "inactivo";
    const confirmed = window.confirm(
      activar
        ? `¿Activar nuevamente a ${usuario.name}?`
        : `¿Desactivar a ${usuario.name}? Ya no podrá iniciar sesión.`,
    );
    if (!confirmed) return;

    try {
      setSaving(true);
      if (activar) {
        await activateUser(usuario.id);
      } else {
        await deactivateUser(usuario.id);
      }
      await loadUsers();
      showToast({
        title: activar ? "Usuario activado" : "Usuario desactivado",
        description: activar
          ? "El usuario podrá volver a ingresar al sistema."
          : "El usuario quedó inactivo y no podrá iniciar sesión.",
        type: "success",
      });
    } catch (error) {
      showToast({
        title: "No se pudo cambiar el estado",
        description: "Verifica tus permisos e inténtalo nuevamente.",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmarEliminar = async () => {
    if (!usuarioAEliminar) return;

    try {
      setSaving(true);
      await deleteUser(usuarioAEliminar.id);
      await loadUsers(); // Recargar la lista
      setUsuarioAEliminar(null);
    } catch (error) {
      console.error("Error al eliminar usuario:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleGuardar = async () => {
    if (
      !usuarioSeleccionado.nombres ||
      !usuarioSeleccionado.apellidos ||
      !usuarioSeleccionado.email
    )
      return;

    try {
      setSaving(true);

      const nombres = usuarioSeleccionado.nombres.trim();
      const apellidos = usuarioSeleccionado.apellidos.trim();

      if (modoEdicion && usuarioSeleccionado.id) {
        // Actualizar usuario existente
        const updateData: UpdateUserData = {
          nombres,
          apellidos,
          email: usuarioSeleccionado.email,
          telefono: usuarioSeleccionado.telefono,
          dni: usuarioSeleccionado.dni,
          cargo: usuarioSeleccionado.cargo,
          role: usuarioSeleccionado.role.toLowerCase(), // Enviar nombre del rol en minúsculas
          activo: usuarioSeleccionado.status === "activo",
        };

        await updateUser(usuarioSeleccionado.id, updateData);
      } else {
        // Crear nuevo usuario
        if (!usuarioSeleccionado.password) {
          alert("La contraseña es requerida para nuevos usuarios");
          setSaving(false);
          return;
        }

        const rolesCatalog = await getRoles();
        const selectedRole = rolesCatalog.find(
          (role: { id: number; name: string }) =>
            role.name.toUpperCase() === usuarioSeleccionado.role.toUpperCase(),
        );

        const createData: CreateUserData = {
          nombres,
          apellidos,
          email: usuarioSeleccionado.email,
          password: usuarioSeleccionado.password,
          password_confirmation: usuarioSeleccionado.password_confirmation,
          role: selectedRole?.id ?? getRoleIdFromName(usuarioSeleccionado.role),
          telefono: usuarioSeleccionado.telefono,
          dni: usuarioSeleccionado.dni,
          cargo: usuarioSeleccionado.cargo,
        };

        await createUser(createData);
      }

      await loadUsers(); // Recargar la lista
      setOpenModal(false);
    } catch (error) {
      console.error("Error al guardar usuario:", error);
      alert(
        "Error al guardar el usuario. Verifica los datos e intenta nuevamente.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleResetPassword = async (usuario: User) => {
    if (resettingUserId) return;
    setResettingUserId(usuario.id);
    try {
      const res = await resetPassword(usuario.id);
      const temp = res?.temporary_password || res?.password || res?.temporay_password || null;
      setTempPassword(temp);
      setShowTempModal(true);
      showToast({ title: "Contraseña generada", description: "Se generó una contraseña temporal", type: "info" });
    } catch (err) {
      console.error("Error al resetear contraseña", err);
      showToast({ title: "Error", description: "No se pudo resetear la contraseña", type: "warning" });
    } finally {
      setResettingUserId(null);
    }
  };

  const canAddUser = user?.role === "SUPERADMIN";

  const openSecurityModal = (usuario: User, action: "reset_2fa" | "recovery_codes") => {
    setSecurityTarget(usuario);
    setSecurityAction(action);
    setSecurityPassword("");
    setSecurityCode("");
    setSecurityReason("");
    setRecoveryCodes([]);
  };

  const closeSecurityModal = () => {
    setSecurityTarget(null);
    setRecoveryCodes([]);
  };

  const handleSecurityAction = async () => {
    if (!securityTarget || !securityPassword || securityCode.length !== 6 || !securityReason.trim()) return;
    setSecurityLoading(true);
    try {
      const payload = { password: securityPassword, code: securityCode, motivo: securityReason.trim() };
      if (securityAction === "reset_2fa") {
        await resetUserTwoFactor(securityTarget.id, payload);
        showToast({ title: "2FA restablecido", description: "El usuario debera configurarlo nuevamente al iniciar sesion.", type: "success" });
        await loadUsers();
        closeSecurityModal();
      } else {
        const response = await regenerateUserRecoveryCodes(securityTarget.id, payload);
        setRecoveryCodes(response.recovery_codes || []);
        showToast({ title: "Codigos regenerados", description: "Descargalos o entregalos al usuario ahora. No volveran a mostrarse.", type: "success" });
      }
    } catch (error: any) {
      showToast({ title: "No se pudo completar la accion", description: error?.response?.data?.message || "Verifica la contrasena, el codigo 2FA y el motivo.", type: "error" });
    } finally {
      setSecurityLoading(false);
    }
  };

  const downloadRecoveryCodes = () => {
    if (!recoveryCodes.length) return;
    const blob = new Blob([recoveryCodes.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `codigos-2fa-${securityTarget?.email || "usuario"}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const filteredPermissionsCatalog = permissionsCatalog.filter((permission) => {
    const term = permissionSearch.trim().toLowerCase();
    if (!term) return true;

    return [
      permission.label,
      permission.description,
      permission.key,
      permission.module,
    ]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(term));
  });

  const permissionsByModule = filteredPermissionsCatalog.reduce(
    (groups, permission) => {
      const moduleName = permission.module || "General";
      groups[moduleName] = [...(groups[moduleName] || []), permission];
      return groups;
    },
    {} as Record<string, PermissionCatalogItem[]>,
  );

  const loadRolesPermissions = async () => {
    try {
      setLoadingRoles(true);
      const data = await getRolesPermissionsConfig();
      setRolesConfig(data.roles);
      setPermissionsCatalog(data.permissions);
    } catch (error) {
      console.error("Error al cargar permisos:", error);
    } finally {
      setLoadingRoles(false);
    }
  };

  const openRoleModal = (role?: RoleWithPermissions) => {
    if (role?.name.toUpperCase() === "SUPERADMIN") return;
    setRoleEditing(role ?? null);
    setRoleName(role?.name ?? "");
    setRoleModalOpen(true);
  };

  const handleRoleSave = async () => {
    const normalizedName = roleName.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(normalizedName)) {
      showToast({
        title: "Nombre no valido",
        description: "Usa solo letras minusculas, numeros, guion o guion bajo.",
        type: "warning",
      });
      return;
    }

    try {
      setRoleSaving(true);
      if (roleEditing) {
        const updated = await updateRole(roleEditing.id, { name: normalizedName });
        setRolesConfig((current) => current.map((role) => role.id === updated.id ? { ...role, ...updated } : role));
      } else {
        const created = await createRole({ name: normalizedName });
        setRolesConfig((current) => [...current, created]);
      }
      setRoleModalOpen(false);
      showToast({
        title: roleEditing ? "Rol actualizado" : "Rol creado",
        description: "Puedes asignarle permisos desde su panel.",
        type: "success",
      });
    } catch (error) {
      console.error("Error al guardar rol:", error);
      showToast({
        title: "No se pudo guardar el rol",
        description: "Verifica que el nombre no este repetido e intenta nuevamente.",
        type: "warning",
      });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleRoleDelete = async (role: RoleWithPermissions) => {
    if (role.name.toUpperCase() === "SUPERADMIN") return;
    if (!window.confirm(`¿Eliminar el rol ${role.name.toUpperCase()}?`)) return;

    try {
      setSavingRoleId(role.id);
      await deleteRole(role.id);
      setRolesConfig((current) => current.filter((item) => item.id !== role.id));
      showToast({
        title: "Rol eliminado",
        description: "El rol fue eliminado correctamente.",
        type: "success",
      });
    } catch (error) {
      console.error("Error al eliminar rol:", error);
      showToast({
        title: "No se pudo eliminar",
        description: "Asegurate de que el rol no tenga usuarios asignados.",
        type: "warning",
      });
    } finally {
      setSavingRoleId(null);
    }
  };

  const toggleRolePermission = async (role: RoleWithPermissions, permission: string) => {
    if (role.name.toUpperCase() === "SUPERADMIN") return;

    const current = new Set(role.permissions);
    const children = permissionsCatalog
      .filter((item) => item.parent === permission || item.key.startsWith(`${permission}.`))
      .map((item) => item.key);

    if (current.has(permission)) {
      current.delete(permission);
      children.forEach((child) => current.delete(child));
    } else {
      current.add(permission);
      children.forEach((child) => current.add(child));
      // const parent = permissionsCatalog.find((item) => item.key === permission)?.parent;
      // if (parent) current.add(parent);
    }

    try {
      setSavingRoleId(role.id);
      const updatedRole = await updateRolePermissions(role.id, Array.from(current));
      setRolesConfig((prev) =>
        prev.map((item) => (item.id === role.id ? updatedRole : item)),
      );
      showToast({
        title: "Permisos actualizados",
        description: `Rol ${role.name} actualizado correctamente.`,
        type: "success",
      });
    } catch (error) {
      console.error("Error al actualizar permisos:", error);
      showToast({
        title: "No se pudo actualizar",
        description: "Intenta nuevamente.",
        type: "warning",
      });
    } finally {
      setSavingRoleId(null);
    }
  };

  return (
    <div className="erp-module-view erp-module-usuarios space-y-4">
      {/* HEADER */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Usuarios
          </h1>
          <p className="text-gray-500 mt-1">
            Gestión de usuarios del sistema ({users.length} total)
          </p>
        </div>

        {canAddUser && (
          <button
            onClick={handleNuevo}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 sm:w-auto sm:gap-2 sm:px-4"
            title="Nuevo Usuario"
          >
            <Plus size={20} />
            <span className="hidden sm:inline">Nuevo Usuario</span>
          </button>
        )}
      </div>

      {canAddUser && (
        <div className="inline-flex rounded-2xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => setActiveTab("usuarios")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "usuarios"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <UsersIcon size={16} />
            Usuarios
          </button>
          <button
            onClick={() => setActiveTab("roles")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "roles"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <ShieldCheck size={16} />
            Roles
          </button>
        </div>
      )}

      {activeTab === "roles" && canAddUser ? (
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-800">Roles y permisos</h2>
              <p className="text-sm text-gray-500">
                Crea roles y controla sus permisos por modulo y accion.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
              <div className="flex h-11 min-w-0 items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 sm:w-72">
                <Search size={18} className="shrink-0 text-gray-500" />
                <input
                  value={permissionSearch}
                  onChange={(event) => setPermissionSearch(event.target.value)}
                  placeholder="Buscar permiso o modulo..."
                  className="w-full bg-transparent text-sm outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => openRoleModal()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Plus size={17} />
                Nuevo rol
              </button>
            </div>
          </div>

          {loadingRoles ? (
            <div className="flex items-center justify-center py-10 text-gray-600">
              <Loader2 size={24} className="mr-2 animate-spin text-blue-600" />
              Cargando permisos...
            </div>
          ) : rolesConfig.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center text-gray-500">
              No se encontraron roles. Revisa que el endpoint /roles este respondiendo.
            </div>
          ) : permissionsCatalog.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center text-gray-500">
              No se encontraron permisos configurados.
            </div>
          ) : (  
            rolesConfig.map((role) => {
              const isSuperadmin = role.name.toUpperCase() === "SUPERADMIN";
              const searching = permissionSearch.trim().length > 0;
              const roleExpanded = searching || expandedRoles.includes(role.id);

              const totalPermissions = permissionsCatalog.length;
              const activePermissions = isSuperadmin
                ? totalPermissions
                : permissionsCatalog.filter((p) =>
                    role.permissions.includes(p.key)
                  ).length;

              return (
                <div
                  key={role.id}
                  className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                >
                  {/* ENCABEZADO DEL ROL */}
                  <button
                    type="button"
                    onClick={() => toggleExpandedRole(role.id)}
                    aria-expanded={roleExpanded}
                    className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-gray-50"
                  >
                    <div>
                      <h2 className="text-base font-bold text-gray-800">
                        {role.name.toUpperCase()}
                      </h2>

                      <p className="mt-1 text-xs text-gray-500">
                        {isSuperadmin
                          ? "Acceso total protegido"
                          : `${activePermissions} de ${totalPermissions} permisos activos`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {savingRoleId === role.id && (
                        <Loader2
                          size={18}
                          className="animate-spin text-blue-600"
                        />
                      )}

                      {!isSuperadmin && (
                        <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => openRoleModal(role)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                            title="Editar rol"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRoleDelete(role)}
                            disabled={savingRoleId === role.id}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Eliminar rol"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}

                      {roleExpanded ? (
                        <ChevronUp size={20} className="text-gray-500" />
                      ) : (
                        <ChevronDown size={20} className="text-gray-500" />
                      )}
                    </div>
                  </button>

                  {/* CONTENIDO DEL ROL */}
                  {roleExpanded && (
                    <div className="space-y-3 border-t border-gray-100 p-4">
                      {Object.entries(permissionsByModule).length === 0 ? (
                        <p className="py-6 text-center text-sm text-gray-500">
                          No hay permisos que coincidan con la búsqueda.
                        </p>
                      ) : (
                        Object.entries(permissionsByModule).map(
                          ([moduleName, permissions]) => {
                            const moduleKey = `${role.id}:${moduleName}`;
                            const moduleExpanded =
                              searching || expandedModules.includes(moduleKey);

                            const moduleActive = isSuperadmin
                              ? permissions.length
                              : permissions.filter((permission) =>
                                  role.permissions.includes(permission.key)
                                ).length;

                            return (
                              <div
                                key={moduleKey}
                                className="overflow-hidden rounded-xl border border-gray-200"
                              >
                                {/* ENCABEZADO DEL MÓDULO */}
                                <button
                                  type="button"
                                  onClick={() => toggleExpandedModule(moduleKey)}
                                  aria-expanded={moduleExpanded}
                                  className="flex w-full items-center justify-between gap-3 bg-gray-50 px-4 py-3 text-left transition hover:bg-gray-100"
                                >
                                  <div>
                                    <h3 className="text-sm font-bold text-gray-700">
                                      {moduleName}
                                    </h3>
                                    <p className="mt-0.5 text-xs text-gray-500">
                                      {moduleActive} de {permissions.length} permisos activos
                                    </p>
                                  </div>

                                  {moduleExpanded ? (
                                    <ChevronUp size={18} className="text-gray-500" />
                                  ) : (
                                    <ChevronDown size={18} className="text-gray-500" />
                                  )}
                                </button>

                                {/* PERMISOS DEL MÓDULO */}
                                {moduleExpanded && (
                                  <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
                                    {permissions.map((permission) => {
                                      const checked =
                                        isSuperadmin ||
                                        role.permissions.includes(permission.key);

                                      return (
                                        <label
                                          key={permission.key}
                                          className={`flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 ${
                                            permission.parent ? "ml-2" : ""
                                          }`}
                                        >
                                          <span className="min-w-0">
                                            <span className="block text-sm font-semibold text-gray-800">
                                              {permission.label}
                                            </span>
                                            <span className="block text-xs text-gray-500">
                                              {permission.description}
                                            </span>
                                          </span>

                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={
                                              isSuperadmin ||
                                              savingRoleId === role.id
                                            }
                                            onChange={() =>
                                              toggleRolePermission(role, permission.key)
                                            }
                                            className="peer sr-only"
                                          />
                                          <span
                                            aria-hidden="true"
                                            className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors after:block after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform ${
                                              checked ? "bg-blue-600 after:translate-x-5" : "bg-slate-300"
                                            } ${
                                              isSuperadmin || savingRoleId === role.id
                                                ? "opacity-60"
                                                : "peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2"
                                            }`}
                                          />
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          }
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
      <>
      {/* BUSCADOR Y FILTRO */}
      <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(260px,1fr)_180px] md:items-end">
          <div className="flex h-11 items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
            <Search size={18} className="text-gray-500 flex-shrink-0" />
            <input
              type="text"
              placeholder="Buscar usuario por nombre, email o rol..."
              value={searchTerm}
              onChange={handleSearch}
              className="bg-transparent outline-none w-full text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Estado
            </label>
            <select
              value={filterEstado}
              onChange={(e) => setFilterEstado(e.target.value)}
              className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Todos</option>
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo</option>
            </select>
          </div>
        </div>
      </div>

      {/* TABLA */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-12 xl:hidden">
            <Loader2 size={32} className="animate-spin text-blue-600" />
            <span className="ml-3 text-gray-600">Cargando usuarios...</span>
          </div>
        ) : (
          <div className="grid gap-3 p-4 xl:hidden">
            {currentItems.length > 0 ? (
              currentItems.map((u) => (
                <div
                  key={u.id}
                  className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-bold text-gray-900">
                        {u.name}
                      </h3>
                      <p className="truncate text-sm text-gray-500">
                        {u.email}
                      </p>
                      {u.cargo && (
                        <p className="truncate text-xs text-gray-400">
                          {u.cargo}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                        u.status === "activo"
                          ? "border-green-200 bg-green-100 text-green-700"
                          : "border-red-200 bg-red-100 text-red-700"
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl bg-gray-50 px-3 py-2 text-sm">
                    <p className="text-xs font-semibold uppercase text-gray-400">
                      Rol
                    </p>
                    <p className="mt-1 font-medium text-gray-700">{u.role}</p>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className={`rounded-full border px-2.5 py-1 ${u.twoFactorEnabled ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                      {u.twoFactorEnabled ? "2FA activo" : "2FA pendiente"}
                    </span>
                    {u.requiresPasswordChange && (
                      <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-orange-700">
                        Cambio de contrasena pendiente
                      </span>
                    )}
                  </div>

                  {canAddUser && (
                    <div className="mt-4 grid grid-cols-4 gap-2 border-t border-gray-100 pt-3">
                      <button
                        onClick={() => handleEditar(u)}
                        className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-blue-100 text-sm font-semibold text-blue-700 hover:bg-blue-200"
                        title="Editar"
                      >
                        <Pencil size={16} />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                      <button
                        onClick={() => void handleCambiarEstado(u)}
                        className={`inline-flex h-11 items-center justify-center gap-1 rounded-xl text-sm font-semibold ${
                          u.status === "activo"
                            ? "bg-amber-100 text-amber-700 hover:bg-amber-200"
                            : "bg-green-100 text-green-700 hover:bg-green-200"
                        }`}
                        title={u.status === "activo" ? "Desactivar usuario" : "Activar usuario"}
                      >
                        <Power size={16} />
                        <span className="hidden sm:inline">
                          {u.status === "activo" ? "Desactivar" : "Activar"}
                        </span>
                      </button>
                      <button
                        onClick={() => handleEliminar(u)}
                        className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-red-100 text-sm font-semibold text-red-700 hover:bg-red-200"
                        title="Eliminar"
                      >
                        <Trash2 size={16} />
                        <span className="hidden sm:inline">Eliminar</span>
                      </button>
                      <button
                        onClick={async () => {
                          if (resettingUserId) return;
                          setResettingUserId(u.id);
                          try {
                            const res = await resetPassword(u.id);
                            const temp =
                              res?.temporary_password ||
                              res?.password ||
                              res?.temporay_password ||
                              null;
                            setTempPassword(temp);
                            setShowTempModal(true);
                            showToast({
                              title: "Contraseña generada",
                              description: "Se generó una contraseña temporal",
                              type: "info",
                            });
                          } catch (err) {
                            console.error("Error al resetear contraseña", err);
                            showToast({
                              title: "Error",
                              description: "No se pudo resetear la contraseña",
                              type: "warning",
                            });
                          } finally {
                            setResettingUserId(null);
                          }
                        }}
                        disabled={resettingUserId === u.id}
                        className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-yellow-100 text-sm font-semibold text-yellow-700 hover:bg-yellow-200 disabled:cursor-not-allowed disabled:opacity-60"
                        title="Resetear contraseña"
                      >
                        {resettingUserId === u.id ? <Loader2 size={16} className="animate-spin" /> : <Key size={16} />}
                        <span className="hidden sm:inline">{resettingUserId === u.id ? "..." : "Reset"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openSecurityModal(u, "reset_2fa")}
                        className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-indigo-100 text-sm font-semibold text-indigo-700 hover:bg-indigo-200"
                        title="Gestionar seguridad y 2FA"
                      >
                        <ShieldAlert size={16} />
                        <span className="hidden sm:inline">2FA</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center text-gray-500">
                {searchTerm || filterEstado
                  ? "No se encontraron usuarios"
                  : "No hay usuarios"}
              </div>
            )}
          </div>
        )}

        <div className="hidden overflow-x-auto xl:block">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={32} className="animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600">Cargando usuarios...</span>
            </div>
          ) : (
            <table className="w-full min-w-[760px]">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                    Usuario
                  </th>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                    Rol
                  </th>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-gray-600">
                    Estado
                  </th>
                  <th className="sticky right-0 z-10 bg-gray-50 text-center px-6 py-4 text-sm font-semibold text-gray-600 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {currentItems.length > 0 ? (
                  currentItems.map((u) => (
                    <tr
                      key={u.id}
                      className="border-b border-gray-100 hover:bg-gray-50 transition-all duration-200"
                    >
                      <td className="px-6 py-5">
                        <h3 className="font-semibold text-gray-800">
                          {u.name}
                        </h3>
                        <p className="text-sm text-gray-500">{u.email}</p>
                        {u.cargo && (
                          <p className="text-xs text-gray-400">{u.cargo}</p>
                        )}
                      </td>

                      <td className="px-6 py-5 text-gray-600">{u.role}</td>

                      <td className="px-6 py-5">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            u.status === "activo"
                              ? "bg-green-100 text-green-700 border border-green-200"
                              : "bg-red-100 text-red-700 border border-red-200"
                          }`}
                        >
                          {u.status}
                        </span>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className={`rounded-full border px-2 py-0.5 ${u.twoFactorEnabled ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                            {u.twoFactorEnabled ? "2FA activo" : "2FA pendiente"}
                          </span>
                          {u.requiresPasswordChange && (
                            <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-orange-700">
                              Cambio de contrasena pendiente
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="sticky right-0 bg-white px-6 py-5 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                        {canAddUser && (
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleEditar(u)}
                              className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center hover:bg-blue-200 transition-all duration-200 hover:scale-105 shadow-sm"
                              title="Editar"
                            >
                              <Pencil size={18} />
                            </button>

                            <button
                              onClick={() => void handleCambiarEstado(u)}
                              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-sm ${
                                u.status === "activo"
                                  ? "bg-amber-100 text-amber-700 hover:bg-amber-200"
                                  : "bg-green-100 text-green-700 hover:bg-green-200"
                              }`}
                              title={u.status === "activo" ? "Desactivar usuario" : "Activar usuario"}
                            >
                              <Power size={18} />
                            </button>

                            <button
                              onClick={() => handleEliminar(u)}
                              className="w-11 h-11 rounded-xl bg-red-100 text-red-600 flex items-center justify-center hover:bg-red-200 transition-all duration-200 hover:scale-105 shadow-sm"
                              title="Eliminar"
                            >
                              <Trash2 size={18} />
                            </button>
                            <button
                              onClick={async () => {
                                if (resettingUserId) return;
                                setResettingUserId(u.id);
                                try {
                                  const res = await resetPassword(u.id);
                                  // esperar { tempPassword }
                                  const temp =
                                    res?.temporary_password ||
                                    res?.password ||
                                    res?.temporay_password ||
                                    null;
                                  setTempPassword(temp);
                                  setShowTempModal(true);
                                  showToast({
                                    title: "Contraseña generada",
                                    description:
                                      "Se generó una contraseña temporal",
                                    type: "info",
                                  });
                                } catch (err) {
                                  console.error(
                                    "Error al resetear contraseña",
                                    err,
                                  );
                                  showToast({
                                    title: "Error",
                                    description:
                                      "No se pudo resetear la contraseña",
                                    type: "warning",
                                  });
                                } finally {
                                  setResettingUserId(null);
                                }
                              }}
                              disabled={resettingUserId === u.id}
                              className="w-11 h-11 rounded-xl bg-yellow-100 text-yellow-700 flex items-center justify-center hover:bg-yellow-200 transition-all duration-200 hover:scale-105 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                              title="Resetear contraseña"
                            >
                              {resettingUserId === u.id ? <Loader2 size={18} className="animate-spin" /> : <Key size={18} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openSecurityModal(u, "reset_2fa")}
                              className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center hover:bg-indigo-200 transition-all duration-200 hover:scale-105 shadow-sm"
                              title="Gestionar seguridad y 2FA"
                            >
                              <ShieldAlert size={18} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-6 py-12 text-center text-gray-500"
                    >
                      {searchTerm || filterEstado
                        ? "No se encontraron usuarios"
                        : "No hay usuarios"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* PAGINACION */}
        {usuariosFiltrados.length > 0 && (
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2 text-sm text-gray-600 sm:flex-row sm:items-center sm:gap-4">
                <span>
                  Mostrando {indexOfFirstItem + 1} a{" "}
                  {Math.min(indexOfLastItem, usuariosFiltrados.length)} de{" "}
                  {usuariosFiltrados.length} usuarios
                </span>
                <PageSizeSelect
                  value={itemsPerPage}
                  onChange={setItemsPerPage}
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

                  {pages.map((page) => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 font-medium ${
                        currentPage === page
                          ? "bg-blue-600 text-white shadow-md hover:shadow-lg"
                          : "text-gray-600 hover:bg-gray-200 hover:shadow-sm"
                      }`}
                    >
                      {page}
                    </button>
                  ))}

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
      </>
      )}

      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">
                  Administracion de acceso
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {roleEditing ? "Editar rol" : "Crear nuevo rol"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {roleEditing
                    ? "El cambio conserva todos los permisos actuales."
                    : "El rol comenzara sin permisos para asignarlos de forma controlada."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
                title="Cerrar"
              >
                <X size={19} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Identificador del rol
                </label>
                <input
                  value={roleName}
                  onChange={(event) => setRoleName(event.target.value.toLowerCase())}
                  placeholder="ejemplo: compras"
                  autoFocus
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Usa letras minusculas, numeros, guion o guion bajo.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  disabled={roleSaving}
                  className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleRoleSave()}
                  disabled={roleSaving || !roleName.trim()}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {roleSaving && <Loader2 size={16} className="animate-spin" />}
                  {roleEditing ? "Guardar cambios" : "Crear rol"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINAR */}
      {usuarioAEliminar && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl border border-gray-200">
            <div className="text-center mb-6">
              <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <Trash2 size={32} className="text-red-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">
                ¿Eliminar usuario?
              </h3>
              <p className="text-gray-600">
                ¿Estás seguro de que deseas eliminar{" "}
                <strong>"{usuarioAEliminar.name}"</strong>?
              </p>
            </div>
            <div className="flex gap-3 pt-6 border-t border-gray-200">
              <button
                onClick={() => setUsuarioAEliminar(null)}
                disabled={saving}
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 px-6 rounded-2xl transition-all duration-200 font-medium disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarEliminar}
                disabled={saving}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-3 px-6 rounded-2xl transition-all duration-200 font-medium shadow-sm hover:shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Eliminando...
                  </>
                ) : (
                  "Eliminar"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {securityTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-950">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Seguridad del usuario</p>
                <h3 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{securityTarget.name}</h3>
                <p className="text-sm text-slate-500">Accion protegida con tus credenciales de superadmin.</p>
              </div>
              <button type="button" onClick={closeSecurityModal} disabled={securityLoading} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" title="Cerrar"><X size={19} /></button>
            </div>
            <div className="space-y-4 py-4">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Accion
                <select value={securityAction} onChange={(event) => { setSecurityAction(event.target.value as "reset_2fa" | "recovery_codes"); setRecoveryCodes([]); }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900">
                  <option value="reset_2fa">Restablecer 2FA</option>
                  <option value="recovery_codes">Regenerar codigos de recuperacion</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Tu contrasena
                <input type="password" value={securityPassword} onChange={(event) => setSecurityPassword(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900" autoComplete="current-password" />
              </label>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Tu codigo 2FA
                <input inputMode="numeric" maxLength={6} value={securityCode} onChange={(event) => setSecurityCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal tracking-[0.3em] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900" placeholder="000000" />
              </label>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Motivo obligatorio
                <textarea value={securityReason} onChange={(event) => setSecurityReason(event.target.value)} rows={3} placeholder="Ej. El usuario cambio de celular y perdio acceso al autenticador." className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900" />
              </label>
              {recoveryCodes.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-bold">Codigos nuevos: guardalos ahora</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">{recoveryCodes.map((code) => <span key={code} className="rounded-lg bg-white px-3 py-2 text-center">{code}</span>)}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join("\n"))} className="rounded-lg border border-amber-300 px-3 py-2 font-semibold hover:bg-amber-100">Copiar codigos</button>
                    <button type="button" onClick={downloadRecoveryCodes} className="inline-flex items-center gap-2 rounded-lg border border-amber-300 px-3 py-2 font-semibold hover:bg-amber-100">
                      <Download size={15} /> Descargar
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={closeSecurityModal} disabled={securityLoading} className="h-11 rounded-xl border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
              <button type="button" onClick={() => void handleSecurityAction()} disabled={securityLoading || !securityPassword || securityCode.length !== 6 || !securityReason.trim()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                {securityLoading && <Loader2 size={16} className="animate-spin" />}
                {securityAction === "reset_2fa" ? "Restablecer 2FA" : "Regenerar codigos"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTempModal && (
        <TempPasswordModal
          isOpen={showTempModal}
          onClose={() => setShowTempModal(false)}
          tempPassword={tempPassword ?? undefined}
        />
      )}

      {/* MODAL CREAR / EDITAR */}
      {openModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-white to-gray-50 w-full max-w-2xl rounded-3xl p-8 shadow-2xl border border-white/50 max-h-[90vh] overflow-y-auto">
            {/* HEADER */}
            <div className="flex items-center justify-between mb-8 pb-6 border-b border-gray-200">
              <div className="space-y-1">
                <h2 className="text-3xl font-bold bg-gradient-to-r from-gray-800 to-gray-600 bg-clip-text text-transparent">
                  {modoEdicion ? "Editar Usuario" : "Nuevo Usuario"}
                </h2>
                <p className="text-gray-500 text-sm">
                  Completa toda la información del usuario
                </p>
              </div>

              <button
                onClick={() => setOpenModal(false)}
                className="w-12 h-12 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-sm"
              >
                <X size={20} className="text-gray-600" />
              </button>
            </div>

            {/* FORM */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* NOMBRES */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    Nombres
                  </label>
                  <input
                    value={usuarioSeleccionado.nombres}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        nombres: e.target.value,
                        name: `${e.target.value} ${usuarioSeleccionado.apellidos}`.trim(),
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="Juan Carlos"
                  />
                </div>

                {/* APELLIDOS */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    Apellidos
                  </label>
                  <input
                    value={usuarioSeleccionado.apellidos}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        apellidos: e.target.value,
                        name: `${usuarioSeleccionado.nombres} ${e.target.value}`.trim(),
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="Pérez Gómez"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* EMAIL */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={usuarioSeleccionado.email}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        email: e.target.value,
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="usuario@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* ROL */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Rol
                  </label>
                  <select
                    value={usuarioSeleccionado.role}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        role: e.target.value,
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                  >
                    <option value="SUPERADMIN">Superadministrador</option>
                    <option value="ADMIN">Administrador</option>
                    <option value="VENTAS">Ventas</option>
                    <option value="SOPORTE">Soporte</option>
                    <option value="LOGISTICA">Logistica</option>
                    <option value="CONTABILIDAD">Contabilidad</option>
                    <option value="LICITACION">Licitaciones</option>
                  </select>
                </div>

                {/* AREA
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">Área</label>
                  <input
                    type="text"
                    value={usuarioSeleccionado.area}
                    readOnly
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 bg-gray-50 text-gray-600 cursor-not-allowed"
                    placeholder="Se determina automáticamente por el rol"
                  />
                </div> */}

                {/* ESTADO - Solo en edición */}
                {modoEdicion && (
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-gray-700">
                      Estado
                    </label>
                    <select
                      value={usuarioSeleccionado.status}
                      onChange={(e) =>
                        setUsuarioSeleccionado({
                          ...usuarioSeleccionado,
                          status: e.target.value as "activo" | "inactivo",
                        })
                      }
                      className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    >
                      <option value="activo">Activo</option>
                      <option value="inactivo">Inactivo</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* TELEFONO */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    value={usuarioSeleccionado.telefono}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        telefono: e.target.value,
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="942834089"
                  />
                </div>

                {/* DNI */}
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">
                    DNI
                  </label>
                  <input
                    value={usuarioSeleccionado.dni}
                    onChange={(e) =>
                      setUsuarioSeleccionado({
                        ...usuarioSeleccionado,
                        dni: e.target.value,
                      })
                    }
                    className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                    placeholder="41962526"
                  />
                </div>
              </div>

              {/* CARGO */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">
                  Cargo
                </label>
                <input
                  value={usuarioSeleccionado.cargo}
                  onChange={(e) =>
                    setUsuarioSeleccionado({
                      ...usuarioSeleccionado,
                      cargo: e.target.value,
                    })
                  }
                  className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                  placeholder="Gerente General"
                />
              </div>

              {/* CONTRASEÑA - Solo para nuevos usuarios */}
              {!modoEdicion && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                      <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                      Contraseña
                    </label>
                    <input
                      type="password"
                      value={usuarioSeleccionado.password}
                      onChange={(e) =>
                        setUsuarioSeleccionado({
                          ...usuarioSeleccionado,
                          password: e.target.value,
                        })
                      }
                      className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                      placeholder="••••••••"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                      <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                      Confirmar Contraseña
                    </label>
                    <input
                      type="password"
                      value={usuarioSeleccionado.password_confirmation}
                      onChange={(e) =>
                        setUsuarioSeleccionado({
                          ...usuarioSeleccionado,
                          password_confirmation: e.target.value,
                        })
                      }
                      className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 bg-white/80 backdrop-blur-sm transition-all duration-200 shadow-sm hover:shadow-md"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
              )}

              {/* BOTONES */}
              <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-gray-200">
                <button
                  onClick={() => setOpenModal(false)}
                  disabled={saving}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-4 px-6 rounded-2xl transition-all duration-200 font-semibold shadow-sm hover:shadow-md disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleGuardar}
                  disabled={
                    saving ||
                    !usuarioSeleccionado.nombres ||
                    !usuarioSeleccionado.apellidos ||
                    !usuarioSeleccionado.email
                  }
                  className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white py-4 px-6 rounded-2xl transition-all duration-200 font-semibold shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-sm flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      {modoEdicion ? "Actualizando..." : "Creando..."}
                    </>
                  ) : modoEdicion ? (
                    "Actualizar Usuario"
                  ) : (
                    "Crear Usuario"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
