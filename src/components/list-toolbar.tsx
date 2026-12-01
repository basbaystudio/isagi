"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";

type Opt = { value: string; label: string };

/**
 * Liste sayfaları için arama + filtre + sıralama çubuğu.
 * Değerler URL'de tutulur; sunucu tarafı sorgu bu parametreleri kullanır.
 */
export function ListToolbar({
  placeholder = "Ara…",
  filters = [],
  sorts,
  search = true,
}: {
  placeholder?: string;
  filters?: { name: string; label: string; options: Opt[] }[];
  sorts?: Opt[];
  search?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const ref = useRef<HTMLFormElement>(null);

  const apply = () => {
    const fd = new FormData(ref.current!);
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of fd.entries()) {
      if (String(v)) p.set(k, String(v));
      else p.delete(k);
    }
    p.delete("page");
    router.push(`${pathname}?${p.toString()}`);
  };

  const active = filters.some((f) => sp.get(f.name)) || !!sp.get("q");

  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      className="mb-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 lg:flex-row lg:items-center"
    >
      {search && (
        <div className="relative flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
            <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.45 4.4l3.08 3.07a.75.75 0 11-1.06 1.06l-3.07-3.07A7 7 0 012 9z" clipRule="evenodd" />
          </svg>
          <input name="q" defaultValue={sp.get("q") ?? ""} placeholder={placeholder} className="input pl-9" aria-label="Ara" />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {filters.map((f) => (
          <select key={f.name} name={f.name} defaultValue={sp.get(f.name) ?? ""} onChange={apply} className="input sm:w-auto" aria-label={f.label}>
            <option value="">{f.label}: Tümü</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ))}
        {sorts && (
          <select name="sort" defaultValue={sp.get("sort") ?? ""} onChange={apply} className="input sm:w-auto" aria-label="Sıralama">
            <option value="">Sıralama: Varsayılan</option>
            {sorts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="btn btn-primary">
          Filtrele
        </button>
        {active && (
          <button type="button" className="btn btn-ghost" onClick={() => router.push(pathname)}>
            Temizle
          </button>
        )}
      </div>
    </form>
  );
}
