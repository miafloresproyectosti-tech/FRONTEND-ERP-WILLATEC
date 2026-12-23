import { type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../AuthContext";

import { hasAnyExactPermission } from "../../utils/permissions";

interface Props {
  children: ReactNode;
  requiredPermission?: string;
  anyExactPermission?: string[];
  allowedRoles?: string[];
}

export function ProtectedRoute({ children, requiredPermission, anyExactPermission, allowedRoles }: Props) {
  const { user, hasPermission, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if ((allowedRoles && !allowedRoles.includes(user.role)) ||
      (anyExactPermission && !hasAnyExactPermission(user, ...anyExactPermission))) {
    return <Navigate to="/not-authorized" replace />;
  }

  // Las rutas con permiso dinámico se autorizan
  // por permiso, independientemente del rol.
  if (requiredPermission) {
    return hasPermission(requiredPermission)
      ? <>{children}</>
      : <Navigate to="/not-authorized" replace />;
  }

  return <>{children}</>;
}
