import { slotAvailability } from "@/lib/ads";

/** Reklam alanı müsaitlik takvimi (sonraki N gün). */
export async function AdCalendar({ slotId, days = 60 }: { slotId: string; days?: number }) {
  const av = await slotAvailability(slotId, new Date(), days);
  const fmt = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "short", timeZone: "Europe/Istanbul" });
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 sm:grid-cols-10">
        {av.map((d) => {
          const cls = d.blocked ? "bg-slate-300 text-slate-600" : !d.available ? "bg-red-100 text-red-700" : d.used > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-800";
          return (
            <div key={d.date.toISOString()} className={`rounded px-1 py-1.5 text-center text-[11px] leading-tight ${cls}`} title={d.blocked ? "Kapatıldı" : `${d.used}/${d.capacity} dolu`}>
              {fmt.format(d.date)}
              <div className="text-[10px] opacity-75">{d.blocked ? "kapalı" : `${d.used}/${d.capacity}`}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-50 ring-1 ring-emerald-200" />Müsait</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-100" />Kısmen dolu</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-red-100" />Dolu</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-slate-300" />Admin tarafından kapatıldı</span>
      </div>
    </div>
  );
}
