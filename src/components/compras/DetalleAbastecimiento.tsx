import { useEffect, useRef, type ReactNode } from "react";
import { ClipboardList, ShoppingBag, X } from "lucide-react";

type Props = {
  tipo: "compra" | "requerimiento";
  numero: string;
  estado: string;
  color: string;
  subtitulo: string;
  cerrar: () => void;
  children: ReactNode;
  acciones?: ReactNode;
};

export default function DetalleAbastecimiento({ tipo, numero, estado, color, subtitulo, cerrar, children, acciones }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const Icono = tipo === "compra" ? ShoppingBag : ClipboardList;
  useEffect(() => {
    const modal = ref.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); cerrar(); }} aria-labelledby="titulo-abastecimiento"
      className="fixed inset-0 m-auto max-h-[94dvh] w-[96vw] max-w-4xl overflow-hidden rounded-2xl bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[94dvh] min-w-0 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <span className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 sm:block"><Icono size={23} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="titulo-abastecimiento" className="break-words text-lg font-bold sm:text-xl">{numero}</h2>
              <span className={"rounded-full border px-2.5 py-1 text-xs font-semibold " + color}>{estado}</span>
            </div>
            <p className="mt-0.5 break-words text-slate-600">{subtitulo}</p>
          </div>
          <button type="button" aria-label="Cerrar detalle" onClick={cerrar} className="rounded-full p-2 text-slate-500 hover:bg-slate-100"><X size={21} /></button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain bg-slate-50 p-3 [overflow-wrap:anywhere] sm:p-5">
          {children}
        </div>
        <footer className="max-h-[34dvh] shrink-0 overflow-y-auto border-t border-slate-200 bg-white p-3 sm:px-5">
          {acciones || <div className="flex justify-end"><button type="button" onClick={cerrar} className="min-h-11 w-full rounded-lg bg-blue-700 px-6 font-semibold text-white hover:bg-blue-800 sm:w-auto">Cerrar</button></div>}
        </footer>
      </div>
    </dialog>
  );
}
