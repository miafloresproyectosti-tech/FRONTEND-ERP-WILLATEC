import { LayoutGrid, List } from "lucide-react";
import { useState } from "react";

export type ListView = "table" | "cards";

export function useListView(module: string, fallback?: ListView) {
  const key = `erp.list-view.${module}`;
  const [view, setView] = useState<ListView | undefined>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === "table" || saved === "cards") return saved;
    } catch { /* Storage may be unavailable. */ }
    return fallback;
  });
  return [view, (next: ListView) => {
    setView(next);
    try { localStorage.setItem(key, next); } catch { /* Keep the current selection. */ }
  }] as const;
}

export function ListViewToggle({ view, onChange, breakpoint = "lg" }: {
  view?: ListView;
  onChange: (view: ListView) => void;
  breakpoint?: "lg" | "xl";
}) {
  const modes = [
    { value: "table", label: "Lista", Icon: List },
    { value: "cards", label: "Tarjetas", Icon: LayoutGrid },
  ] as const;
  return <div role="group" aria-label="Vista de resultados" className="inline-flex w-fit shrink-0 gap-1 rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
    {modes.map(({ value, label, Icon }) => {
      const selected = view === value;
      const responsive = value === "table"
        ? (breakpoint === "xl" ? "xl:bg-blue-600 xl:text-white" : "lg:bg-blue-600 lg:text-white")
        : (breakpoint === "xl" ? "max-xl:bg-blue-600 max-xl:text-white" : "max-lg:bg-blue-600 max-lg:text-white");
      return <button key={value} type="button" aria-label={label} aria-pressed={selected} title={label} onClick={() => onChange(value)} className={`grid h-8 w-9 place-items-center rounded-md ${selected ? "bg-blue-600 text-white" : "text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"} ${view ? "" : responsive}`}>
        <Icon size={16} />
      </button>;
    })}
  </div>;
}
