import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/labels";
import { buildQuery, type SP } from "@/lib/list";
import { initials } from "@/lib/format";

const toneCls: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  orange: "bg-brand-50 text-brand-700 ring-brand-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  navy: "bg-navy-100 text-navy-800 ring-navy-200",
  yellow: "bg-amber-50 text-amber-800 ring-amber-200",
};

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${toneCls[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ map, value }: { map: Record<string, [string, Tone]>; value: string }) {
  const [label, tone] = map[value] ?? [value, "gray" as Tone];
  return <Badge tone={tone}>{label}</Badge>;
}

export function DemoBadge() {
  return (
    <span title="Bu kayıt yatırımcı demosu için oluşturulmuş örnek veridir; gerçek bir ticari kuruluşu temsil etmez." className="inline-flex items-center rounded border border-dashed border-slate-300 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
      Demo
    </span>
  );
}

export function PremiumBadge({ label = "Premium" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-500 to-amber-500 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
      <svg viewBox="0 0 20 20" className="h-3 w-3" fill="currentColor" aria-hidden><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" /></svg>
      {label}
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path fillRule="evenodd" d="M10 1.5l2.4 1.7 2.9-.2.9 2.8 2.4 1.7-.9 2.8.9 2.8-2.4 1.7-.9 2.8-2.9-.2L10 18.5l-2.4-1.7-2.9.2-.9-2.8L1.4 12.5l.9-2.8-.9-2.8 2.4-1.7.9-2.8 2.9.2L10 1.5zm3.7 6.2a.75.75 0 00-1.1-1l-3.6 4-1.6-1.7a.75.75 0 10-1.1 1l2.2 2.3a.75.75 0 001.1 0l4.1-4.6z" clipRule="evenodd" />
      </svg>
      Doğrulanmış
    </span>
  );
}

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-700">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, actions, children, className = "", pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-navy-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={pad ? "card-pad" : ""}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, href, tone = "navy" }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "navy" | "orange" | "green" | "red" }) {
  const bar = { navy: "bg-navy-700", orange: "bg-brand-500", green: "bg-emerald-500", red: "bg-red-500" }[tone];
  const inner = (
    <div className="card relative h-full overflow-hidden p-4 transition-shadow hover:shadow-sm">
      <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} />
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-navy-100 text-navy-700">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path d="M3 7h18M5 7l1 13h12l1-13M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="font-semibold text-navy-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export type Col = { label: string; sort?: string; className?: string };

/** Sıralanabilir başlıklı tablo. Satırlar children olarak verilir. */
export function Table({ cols, sp, children, empty }: { cols: Col[]; sp?: SP; children: ReactNode; empty?: ReactNode }) {
  const current = sp ? (Array.isArray(sp.sort) ? sp.sort[0] : sp.sort) ?? "" : "";
  const hasRows = Array.isArray(children) ? children.flat().filter(Boolean).length > 0 : !!children;
  if (!hasRows && empty) return <>{empty}</>;
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              {cols.map((c) => {
                if (!c.sort || !sp) return <th key={c.label} className={c.className}>{c.label}</th>;
                const [k, d] = current.split(":");
                const active = k === c.sort;
                const next = active && d === "desc" ? "asc" : "desc";
                return (
                  <th key={c.label} className={c.className}>
                    <Link href={buildQuery(sp, { sort: `${c.sort}:${next}`, page: null })} className="inline-flex items-center gap-1 hover:text-navy-800">
                      {c.label}
                      <span className={active ? "text-brand-600" : "text-slate-300"}>{active ? (d === "asc" ? "▲" : "▼") : "↕"}</span>
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

export function Pagination({ total, page, pageSize, sp }: { total: number; page: number; pageSize: number; sp: SP }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const nums: number[] = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) nums.push(i);
  return (
    <nav className="mt-4 flex flex-col items-center justify-between gap-3 text-sm sm:flex-row" aria-label="Sayfalama">
      <p className="text-slate-500">
        Toplam <b className="text-slate-700">{total}</b> kayıttan {from}–{to} arası gösteriliyor
      </p>
      <div className="flex items-center gap-1">
        <PageLink sp={sp} page={page - 1} disabled={page <= 1}>‹ Önceki</PageLink>
        {nums.map((n) => (
          <PageLink key={n} sp={sp} page={n} active={n === page}>{n}</PageLink>
        ))}
        <PageLink sp={sp} page={page + 1} disabled={page >= pages}>Sonraki ›</PageLink>
      </div>
    </nav>
  );
}

function PageLink({ sp, page, children, disabled, active }: { sp: SP; page: number; children: ReactNode; disabled?: boolean; active?: boolean }) {
  const cls = `rounded-md px-3 py-1.5 ${active ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;
  if (disabled) return <span className={`${cls} opacity-40`}>{children}</span>;
  return <Link href={buildQuery(sp, { page })} className={cls}>{children}</Link>;
}

export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} width={size} height={size} className="shrink-0 rounded-lg border border-slate-200 bg-white object-contain" style={{ width: size, height: size }} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-navy-900 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials(name)}
    </span>
  );
}

const PALETTE = ["from-navy-700 to-navy-900", "from-brand-500 to-brand-700", "from-emerald-600 to-emerald-800", "from-sky-600 to-navy-700", "from-slate-500 to-slate-700", "from-amber-500 to-brand-600"];

/** Ürün görseli yoksa kategori adına göre tutarlı bir yer tutucu gösterir. */
export function ProductThumb({ src, name, category, className = "h-40" }: { src?: string | null; name: string; category?: string; className?: string }) {
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={`w-full bg-slate-50 object-cover ${className}`} />;
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <div className={`flex w-full flex-col items-center justify-center bg-gradient-to-br ${PALETTE[h % PALETTE.length]} px-3 text-center text-white ${className}`}>
      <span className="text-2xl font-bold opacity-90">{initials(name)}</span>
      {category && <span className="mt-1 text-[11px] uppercase tracking-wider opacity-75">{category}</span>}
    </div>
  );
}

export function DL({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</dt>
          <dd className="mt-0.5 break-words text-slate-800">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "success"; title?: string; children: ReactNode }) {
  const cls = {
    info: "border-navy-200 bg-navy-50 text-navy-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tone];
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`} role="status">
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="text-amber-500" aria-hidden>
        {"★★★★★".slice(0, Math.round(value))}
        <span className="text-slate-300">{"★★★★★".slice(Math.round(value))}</span>
      </span>
      <span className="font-medium text-slate-700">{value ? value.toFixed(1) : "—"}</span>
      {count !== undefined && <span className="text-slate-400">({count})</span>}
    </span>
  );
}

export function Timeline({ items }: { items: { title: ReactNode; meta: ReactNode; body?: ReactNode }[] }) {
  if (!items.length) return <p className="text-sm text-slate-500">Henüz kayıt yok.</p>;
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
      {items.map((it, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-navy-600 ring-1 ring-navy-200" />
          <div className="text-sm font-medium text-slate-800">{it.title}</div>
          <div className="text-xs text-slate-500">{it.meta}</div>
          {it.body && <div className="mt-1 text-sm text-slate-600">{it.body}</div>}
        </li>
      ))}
    </ol>
  );
}
