import Link from "next/link";
import type { ProductCardData } from "@/lib/catalog";
import { fileUrl } from "@/lib/storage";
import { formatNumber, formatTL } from "@/lib/format";
import { Badge, DemoBadge, PremiumBadge, ProductThumb } from "./ui";
import { withBase } from "@/lib/paths";

export function ProductCard({ p, href, sponsoredId }: { p: ProductCardData; href: string; sponsoredId?: string }) {
  const minPrice = p.priceTiers.length ? Math.min(...p.priceTiers.map((t) => Number(t.unitPrice))) : null;
  const link = sponsoredId ? `/api/ads/${sponsoredId}/click` : href;
  const body = (
    <>
      <div className="relative">
        <ProductThumb src={fileUrl(p.images[0]?.fileId)} name={p.name} category={p.category.parent?.name ?? p.category.name} className="h-36" />
        {sponsoredId && <span className="absolute left-2 top-2 rounded bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Sponsorlu</span>}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <p className="line-clamp-2 text-sm font-semibold text-navy-900 group-hover:text-brand-600">{p.name}</p>
        <p className="mt-1 truncate text-xs text-slate-500">{p.supplier.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {p.supplier.isPremium && <PremiumBadge />}
          {p.supplier.status === "APPROVED" ? <Badge tone="green">Doğrulanmış</Badge> : <Badge tone="yellow">Doğrulama sürecinde</Badge>}
          {p.isDemo && <DemoBadge />}
        </div>
        <div className="mt-auto pt-3">
          {minPrice !== null && (
            <p className="text-base font-bold text-navy-900">
              {formatTL(minPrice)} <span className="text-xs font-normal text-slate-500">/ {p.unit}&apos;dan başlayan</span>
            </p>
          )}
          <p className="text-xs text-slate-500">Min. sipariş: {formatNumber(p.moq)} {p.unit}</p>
        </div>
      </div>
    </>
  );
  const cls = `group card flex flex-col overflow-hidden transition-shadow hover:shadow-md ${p.supplier.isPremium ? "border-brand-200" : ""}`;
  // Reklam tıklaması Route Handler'a gider (tıklama kaydı + yönlendirme); ham <a> için basePath elle eklenir.
  if (sponsoredId) return <a href={withBase(link)} className={cls}>{body}</a>;
  return <Link href={link} className={cls}>{body}</Link>;
}
