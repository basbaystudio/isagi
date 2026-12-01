import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { mainCategories, visibleSupplierWhere } from "@/lib/catalog";
import { fileUrl } from "@/lib/storage";
import { ListToolbar } from "@/components/list-toolbar";
import { Avatar, Badge, DemoBadge, EmptyState, PageHeader, Pagination, PremiumBadge, Stars } from "@/components/ui";
import { listParams, type SP } from "@/lib/list";
import { searchSuppliers } from "@/lib/search";
import { Notice } from "@/components/ui";
import { REGIONS, TR_CITIES } from "@/lib/format";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Tedarikçiler" };

export default async function Suppliers({ searchParams }: { searchParams: Promise<SP> }) {
  await requireBuyerPage();
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { puan: "rating", ad: "name", yeni: "createdAt" }, defaultSort: "puan:desc", pageSize: 12 });
  const cats = await mainCategories();
  const hits = lp.q ? await searchSuppliers(lp.q) : null;
  const where: Prisma.CompanyWhereInput = {
    ...visibleSupplierWhere,
    ...(hits ? { id: { in: hits.map((h) => h.id) } } : {}),
    ...(lp.get("sektor") ? { sectors: { has: lp.get("sektor") } } : {}),
    ...(lp.get("il") ? { city: lp.get("il") } : {}),
    ...(lp.get("bolge") ? { serviceRegions: { hasSome: [lp.get("bolge"), "Tüm Türkiye"] } } : {}),
    ...(lp.get("dogrulanmis") === "1" ? { status: "APPROVED" } : {}),
  };
  const include = { _count: { select: { products: { where: { status: "ACTIVE" as const } } } } };
  let items;
  let total;
  if (hits && !lp.get("sort")) {
    const all = await db.company.findMany({ where, select: { id: true, isPremium: true } });
    const score = new Map(hits.map((h) => [h.id, h.score]));
    const ids = all.map((c) => ({ id: c.id, s: (score.get(c.id) ?? 0) + (c.isPremium ? 0.05 : 0) })).sort((a, b) => b.s - a.s).slice(lp.skip, lp.skip + lp.take).map((x) => x.id);
    const rows = await db.company.findMany({ where: { id: { in: ids } }, include });
    items = ids.map((id) => rows.find((r) => r.id === id)!);
    total = all.length;
  } else {
    [items, total] = await Promise.all([
      db.company.findMany({ where, orderBy: [{ isPremium: "desc" }, lp.orderBy], skip: lp.skip, take: lp.take, include }),
      db.company.count({ where }),
    ]);
  }
  const fuzzyOnly = !!hits && hits.length > 0 && !hits.some((h) => h.exact);
  return (
    <>
      <PageHeader title="Tedarikçiler" description="Üretici, toptancı ve distribütörleri firma adı, sektör veya şehirle arayın." actions={<Link href={`/firma/urunler${lp.q ? `?q=${encodeURIComponent(lp.q)}` : ""}`} className="btn btn-outline">Ürün olarak ara</Link>} />
      <ListToolbar
        placeholder="Firma adı, sektör veya şehir… (yazım hatalarına duyarsız)"
        filters={[
          { name: "sektor", label: "Faaliyet alanı", options: cats.map((c) => ({ value: c.name, label: c.name })) },
          { name: "il", label: "İl", options: TR_CITIES.map((c) => ({ value: c, label: c })) },
          { name: "bolge", label: "Hizmet bölgesi", options: REGIONS.filter((r) => r !== "Tüm Türkiye").map((r) => ({ value: r, label: r })) },
          { name: "dogrulanmis", label: "Doğrulama", options: [{ value: "1", label: "Yalnızca doğrulanmış" }] },
        ]}
        sorts={[{ value: "puan:desc", label: "En yüksek puan" }, { value: "ad:asc", label: "Ada göre" }, { value: "yeni:desc", label: "En yeni" }]}
      />
      {fuzzyOnly && <div className="mb-4"><Notice tone="info">“{lp.q}” için birebir eşleşme bulunamadı. Yazımına en yakın firmalar gösteriliyor.</Notice></div>}
      {items.length === 0 ? <EmptyState title="Tedarikçi bulunamadı" description="Filtreleri değiştirerek tekrar deneyin." /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => (
            <Link key={s.id} href={`/firma/tedarikciler/${s.id}`} className={`card flex flex-col p-5 transition hover:shadow-md ${s.isPremium ? "border-brand-200 bg-brand-50/30" : ""}`}>
              <div className="flex items-start gap-3">
                <Avatar name={s.name} src={fileUrl(s.logoFileId)} size={48} />
                <div className="min-w-0">
                  <p className="font-semibold text-navy-900">{s.name}</p>
                  <p className="text-xs text-slate-500">{s.city} · {s._count.products} ürün</p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 flex-1 text-sm text-slate-600">{s.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {s.isPremium && <PremiumBadge label="Premium Toptancı" />}
                {s.status === "APPROVED" ? <Badge tone="green">Doğrulanmış</Badge> : <Badge tone="yellow">Doğrulama sürecinde</Badge>}
                <Stars value={s.rating} count={s.ratingCount} />
                {s.isDemo && <DemoBadge />}
              </div>
            </Link>
          ))}
        </div>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
