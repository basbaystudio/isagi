"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type T = { id: number; message: string; type: "success" | "error" };

export function toast(message: string, type: "success" | "error" = "success") {
  window.dispatchEvent(new CustomEvent("isagi-toast", { detail: { message, type } }));
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail as Omit<T, "id">;
      const id = Date.now() + Math.random();
      setItems((s) => [...s, { ...d, id }]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), d.message.length > 80 ? 20000 : 5000);
    };
    window.addEventListener("isagi-toast", h);
    return () => window.removeEventListener("isagi-toast", h);
  }, []);

  // Yönlendirme sonrası flash mesajı
  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )isagi_flash=([^;]+)/);
    if (!m) return;
    document.cookie = "isagi_flash=; Max-Age=0; path=/";
    try {
      const v = JSON.parse(decodeURIComponent(decodeURIComponent(m[1])));
      if (v?.message) toast(v.message, v.type);
    } catch {
      /* yoksay */
    }
  }, [pathname]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 sm:right-4 sm:left-auto sm:items-end" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          role={t.type === "error" ? "alert" : "status"}
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lg ${t.type === "error" ? "border-red-200" : "border-emerald-200"}`}
        >
          <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${t.type === "error" ? "bg-red-600" : "bg-emerald-600"}`}>
            {t.type === "error" ? "!" : "✓"}
          </span>
          <p className="flex-1 text-slate-800">{t.message}</p>
          <button type="button" className="text-slate-400 hover:text-slate-600" onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))} aria-label="Kapat">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
