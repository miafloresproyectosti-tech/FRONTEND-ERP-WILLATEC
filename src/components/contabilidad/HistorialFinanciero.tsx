import { useState } from "react";
import api from "../../services/api";

type Movimiento = {
  id: number;
  monto: number | string;
  moneda?: { codigo?: string };
  fecha_pago?: string;
  fecha_cobro?: string;
  metodo_pago?: string;
  metodo_cobro?: string;
  referencia?: string;
  estado?: string;
  constancia_path?: string;
  creado_por?: { nombres?: string; apellidos?: string };
};

export default function HistorialFinanciero({
  movimientos,
  tipo,
  editable,
}: {
  movimientos: Movimiento[];
  tipo: "pagos" | "cobros";
  editable: boolean;
}) {
  const [guardados, setGuardados] = useState<number[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  async function gestionar(id: number, accion: "ver" | "descargar" | File) {
    setOcupado(true);
    setError("");
    try {
      const url = `/contabilidad/${tipo}/${id}/constancia`;
      if (accion instanceof File) {
        const datos = new FormData();
        datos.append("constancia", accion);
        await api.post(url, datos);
        setGuardados((previos) => [...previos, id]);
      } else {
        const respuesta = await api.get<Blob>(url, { responseType: "blob" });
        const temporal = URL.createObjectURL(respuesta.data);
        const enlace = document.createElement("a");
        enlace.href = temporal;
        enlace.target = "_blank";
        enlace.rel = "noopener";
        if (accion === "descargar") {
          const extension = respuesta.data.type.split("/")[1] || "pdf";
          enlace.download = `constancia-${id}.${extension}`;
        }
        enlace.click();
        window.setTimeout(() => URL.revokeObjectURL(temporal), 60_000);
      }
    } catch {
      setError(
        "No se pudo procesar la constancia. Verifica tus permisos y el archivo (PDF o imagen, hasta 10 MB).",
      );
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Historial de {tipo}</h3>
      {error && <p role="alert">{error}</p>}
      {ocupado && <p role="status">Procesando constancia…</p>}
      {!movimientos.length && <p>Sin movimientos registrados.</p>}
      {movimientos.map((movimiento) => {
        const tieneConstancia = Boolean(
          movimiento.constancia_path || guardados.includes(movimiento.id),
        );
        return (
          <article
            key={movimiento.id}
            className="space-y-2 rounded-xl border p-3 text-sm"
          >
            <p>
              {movimiento.fecha_pago || movimiento.fecha_cobro || "Sin fecha"} ·{" "}
              {movimiento.moneda?.codigo} {movimiento.monto} ·{" "}
              {movimiento.estado}
            </p>
            <p>
              {movimiento.metodo_pago ||
                movimiento.metodo_cobro ||
                "Sin método"}{" "}
              · {movimiento.referencia || "Sin referencia"}
            </p>
            <p>
              {[
                movimiento.creado_por?.nombres,
                movimiento.creado_por?.apellidos,
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
            <div className="flex flex-wrap gap-3">
              {tieneConstancia && (
                <>
                  <button
                    disabled={ocupado}
                    onClick={() => gestionar(movimiento.id, "ver")}
                  >
                    Ver constancia
                  </button>
                  <button
                    disabled={ocupado}
                    onClick={() => gestionar(movimiento.id, "descargar")}
                  >
                    Descargar
                  </button>
                </>
              )}
              {editable && (
                <label>
                  {tieneConstancia
                    ? "Reemplazar constancia"
                    : "Adjuntar constancia"}
                  <input
                    type="file"
                    disabled={ocupado}
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(event) => {
                      const archivo = event.target.files?.[0];
                      if (archivo) void gestionar(movimiento.id, archivo);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
