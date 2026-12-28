import { useState } from "react";
import { useAuth } from "../../AuthContext";
import api from "../../services/api";

type Props = {
  recurso: "licencias" | "hostings";
  id: number;
  activo: boolean;
  onSaved: (activo: boolean) => void;
};

export function Recordatorios({ recurso, id, activo, onSaved }: Props) {
  const { hasPermission } = useAuth();
  const editable = hasPermission("servicios.editar");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function toggle() {
    if (saving || !editable) return;
    setSaving(true);
    setError(false);
    try {
      const { data } = await api.patch(`/${recurso}/${id}/recordatorios`, {
        recordatorios_activos: !activo,
      });
      if (typeof data.recordatorios_activos !== "boolean") throw new Error();
      onSaved(data.recordatorios_activos);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Recordatorios de renovación</p>
          <p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {saving ? "Guardando..." : activo ? "Correos automáticos de vencimiento activos" : "Correos de vencimiento suspendidos"}
          </p>
        </div>
        <button type="button" role="switch" aria-checked={activo} aria-label="Recordatorios de renovación"
          disabled={!editable || saving} onClick={toggle}
          className={`flex h-6 w-11 shrink-0 items-center rounded-full p-1 disabled:opacity-60 ${activo ? "bg-blue-600" : "bg-slate-500"}`}>
          <span className={`size-4 rounded-full bg-white transition-transform ${activo ? "translate-x-5" : ""}`} />
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">No se pudo guardar el cambio. Vuelve a intentarlo.</p>}
    </div>
  );
}
