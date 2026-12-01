"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { Logo } from "./logo";

export type MenuItem = { href: string; label: string; icon: string; badge?: number; exact?: boolean };

/**
 * Panel iskeleti. variant="admin" Süper Admin paneli için ayrı (koyu) bir görünüm kullanır.
 */
export function Shell({
  variant,
  menu,
  panelLabel,
  user,
  companyName,
  topNotice,
  logoutAction,
  notificationHref,
  unread = 0,
  children,
}: {
  variant: "buyer" | "supplier" | "admin";
  menu: MenuItem[];
  panelLabel: string;
  user: { name: string; email: string; roleLabel: string };
  companyName?: string;
  topNotice?: ReactNode;
  logoutAction: () => Promise<void>;
  notificationHref: string;
  unread?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const admin = variant === "admin";

  const isActive = (m: MenuItem) => {
    const base = menu[0].href;
    if (m.href === base || m.exact) return pathname === m.href;
    return pathname === m.href || pathname.startsWith(m.href + "/");
  };

  const side = (
    <aside
      className={`flex h-full w-72 flex-col ${admin ? "bg-navy-950 text-navy-100" : "border-r border-slate-200 bg-white text-slate-700"}`}
    >
      <div className={`flex h-16 shrink-0 items-center gap-3 px-5 ${admin ? "border-b border-white/10" : "border-b border-slate-100"}`}>
        <Logo dark={admin} />
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${admin ? "bg-brand-500 text-white" : "bg-navy-100 text-navy-800"}`}
        >
          {panelLabel}
        </span>
      </div>
      {companyName && (
        <div className="border-b border-slate-100 px-5 py-3">
          <p className="text-[11px] uppercase tracking-wide text-slate-400">Firma</p>
          <p className="truncate text-sm font-semibold text-navy-900">{companyName}</p>
        </div>
      )}
      <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Panel menüsü">
        <ul className="space-y-0.5">
          {menu.map((m) => {
            const active = isActive(m);
            const cls = admin
              ? active
                ? "bg-white/10 text-white"
                : "text-navy-200 hover:bg-white/5 hover:text-white"
              : active
                ? "bg-navy-50 text-navy-900 font-semibold"
                : "text-slate-600 hover:bg-slate-50 hover:text-navy-900";
            return (
              <li key={m.href}>
                <Link href={m.href} className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${cls}`}>
                  {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded bg-brand-500" />}
                  <Icon name={m.icon} className={`h-[18px] w-[18px] shrink-0 ${active ? "text-brand-500" : admin ? "text-navy-300" : "text-slate-400 group-hover:text-navy-600"}`} />
                  <span className="flex-1 truncate">{m.label}</span>
                  {!!m.badge && (
                    <span className="rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{m.badge > 99 ? "99+" : m.badge}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className={`border-t px-4 py-3 ${admin ? "border-white/10" : "border-slate-100"}`}>
        <p className={`truncate text-sm font-medium ${admin ? "text-white" : "text-navy-900"}`}>{user.name}</p>
        <p className={`truncate text-xs ${admin ? "text-navy-300" : "text-slate-500"}`}>{user.roleLabel}</p>
        <form action={logoutAction} className="mt-2">
          <button className={`flex items-center gap-2 text-xs font-medium ${admin ? "text-navy-200 hover:text-white" : "text-slate-500 hover:text-red-600"}`}>
            <Icon name="logout" className="h-4 w-4" /> Çıkış yap
          </button>
        </form>
      </div>
    </aside>
  );

  return (
    <div className={`min-h-screen ${admin ? "bg-slate-100" : "bg-slate-50"}`}>
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">{side}</div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 shadow-xl">{side}</div>
        </div>
      )}
      <div className="lg:pl-72">
        <header
          className={`sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 sm:px-6 ${admin ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white/95 backdrop-blur"}`}
        >
          <button type="button" className="rounded-lg p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç">
            <Icon name="menu" />
          </button>
          <div className="min-w-0 flex-1">
            {variant === "buyer" ? (
              <form
                role="search"
                className="flex max-w-xl items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const q = String(fd.get("q") ?? "").trim();
                  router.push(`${fd.get("tur") === "firma" ? "/firma/tedarikciler" : "/firma/urunler"}${q ? `?q=${encodeURIComponent(q)}` : ""}`);
                }}
              >
                <select name="tur" className="rounded-md border-0 bg-white px-2 py-1.5 text-xs font-medium text-navy-900" aria-label="Arama türü">
                  <option value="urun">Ürün</option>
                  <option value="firma">Firma</option>
                </select>
                <input name="q" placeholder="Ürün veya firma ara…" className="min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" aria-label="Ara" />
                <button className="rounded-md bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white">Ara</button>
              </form>
            ) : admin ? (
              <p className="truncate text-sm font-semibold">ISAGI Yönetim Merkezi</p>
            ) : (
              <p className="truncate text-sm text-slate-500">
                Hoş geldiniz, <span className="font-semibold text-navy-900">{user.name}</span>
              </p>
            )}
          </div>
          <Link href={notificationHref} className={`relative rounded-lg p-2 ${admin ? "hover:bg-white/10" : "text-slate-500 hover:bg-slate-100"}`} aria-label="Bildirimler">
            <Icon name="bell" />
            {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" />}
          </Link>
          <div className="hidden text-right sm:block">
            <p className={`text-xs ${admin ? "text-navy-200" : "text-slate-500"}`}>{user.email}</p>
          </div>
        </header>
        {topNotice}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
